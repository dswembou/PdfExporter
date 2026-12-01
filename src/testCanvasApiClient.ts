import assert from "node:assert/strict";
import { createCanvasApiClient } from "./canvasApiClient.js";

const baseUrl = "https://canvas.example.test";
const token = "test-token-that-must-not-leak";

function jsonResponse(
  value: unknown,
  init: ResponseInit = {}
): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    ...init,
    headers: {
      "content-type": "application/json",
      ...init.headers
    }
  });
}

async function expectReject(
  action: () => Promise<unknown>,
  pattern: RegExp
): Promise<void> {
  await assert.rejects(action, error => {
    assert.ok(error instanceof Error);
    assert.match(error.message, pattern);
    assert.equal(error.message.includes(token), false);
    return true;
  });
}

async function main() {
  let requestCount = 0;

  const successClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async (input, init) => {
      requestCount++;
      const url = new URL(String(input));
      assert.equal(url.origin, baseUrl);
      assert.equal(url.searchParams.get("per_page"), "100");
      assert.equal(init?.redirect, "error");
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        `Bearer ${token}`
      );

      if (requestCount === 1) {
        return jsonResponse([{ id: 1 }], {
          headers: {
            link:
              `<${baseUrl}/api/v1/courses/1/modules?page=2&per_page=100>; rel="next"`
          }
        });
      }

      return jsonResponse([{ id: 2 }]);
    }
  });

  assert.deepEqual(
    await successClient.getAll<{ id: number }>(
      "/api/v1/courses/1/modules"
    ),
    [{ id: 1 }, { id: 2 }]
  );
  assert.equal(requestCount, 2);

  let crossOriginRequests = 0;
  const crossOriginClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async () => {
      crossOriginRequests++;
      return jsonResponse([{ id: 1 }], {
        headers: {
          link:
            '<https://attacker.example/api/v1/items?page=2>; rel="next"'
        }
      });
    }
  });

  await expectReject(
    () => crossOriginClient.getAll("/api/v1/items"),
    /buiten de toegestane Canvas-origin/
  );
  assert.equal(crossOriginRequests, 1);

  for (const status of [401, 403, 404, 429, 500, 503]) {
    const statusClient = createCanvasApiClient(baseUrl, token, {
      fetchImpl: async () => new Response(null, { status })
    });

    await expectReject(
      () => statusClient.getJson("/api/v1/courses/1"),
      new RegExp(`HTTP ${status}`)
    );
  }

  const invalidJsonClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async () => new Response("{ongeldig", {
      headers: {
        "content-type": "application/json"
      }
    })
  });
  await expectReject(
    () => invalidJsonClient.getJson("/api/v1/courses/1"),
    /ongeldige JSON/
  );

  const wrongContentTypeClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async () => new Response("html", {
      headers: {
        "content-type": "text/html"
      }
    })
  });
  await expectReject(
    () => wrongContentTypeClient.getJson("/api/v1/courses/1"),
    /JSON-inhoudstype/
  );

  const networkErrorClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async () => {
      throw new Error(`Netwerkfout met ${token}`);
    }
  });
  await expectReject(
    () => networkErrorClient.getJson("/api/v1/courses/1"),
    /request mislukt/
  );

  const timeoutClient = createCanvasApiClient(baseUrl, token, {
    timeoutMs: 1,
    fetchImpl: async (_input, init) => new Promise<Response>(
      (_resolve, reject) => {
        const signal = init?.signal;

        if (signal?.aborted) {
          reject(new Error("afgebroken"));
          return;
        }

        signal?.addEventListener(
          "abort",
          () => reject(new Error("afgebroken")),
          { once: true }
        );
      }
    )
  });
  await expectReject(
    () => timeoutClient.getJson("/api/v1/courses/1"),
    /tijdslimiet/
  );

  const oversizedClient = createCanvasApiClient(baseUrl, token, {
    maxResponseBytes: 10,
    fetchImpl: async () => jsonResponse({ value: "te groot" })
  });
  await expectReject(
    () => oversizedClient.getJson("/api/v1/courses/1"),
    /groottelimiet/
  );

  let page = 0;
  const pageLimitClient = createCanvasApiClient(baseUrl, token, {
    maxPages: 2,
    fetchImpl: async () => {
      page++;
      return jsonResponse([{ page }], {
        headers: {
          link:
            `<${baseUrl}/api/v1/items?page=${page + 1}>; rel="next"`
        }
      });
    }
  });
  await expectReject(
    () => pageLimitClient.getAll("/api/v1/items"),
    /maximale aantal pagina's/
  );
  assert.equal(page, 2);

  const itemLimitClient = createCanvasApiClient(baseUrl, token, {
    maxItems: 1,
    fetchImpl: async () => jsonResponse([{ id: 1 }, { id: 2 }])
  });
  await expectReject(
    () => itemLimitClient.getAll("/api/v1/items"),
    /maximale aantal items/
  );

  const loopClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async input => jsonResponse([], {
      headers: {
        link: `<${String(input)}>; rel="next"`
      }
    })
  });
  await expectReject(
    () => loopClient.getAll("/api/v1/items"),
    /paginatie bevat een lus/
  );

  assert.throws(
    () => createCanvasApiClient("http://canvas.example.test", token),
    /moet HTTPS/
  );
  assert.throws(
    () => createCanvasApiClient(
      "https://user:password@canvas.example.test",
      token
    ),
    /moet HTTPS/
  );

  const pathClient = createCanvasApiClient(baseUrl, token, {
    fetchImpl: async () => jsonResponse({})
  });
  await expectReject(
    () => pathClient.getJson("https://canvas.example.test/not-api"),
    /buiten de toegestane Canvas-origin/
  );

  console.log("Veilige Canvas API-laag geslaagd.");
  console.log("Origin-, paginatie-, limiet- en HTTP-fouttests geslaagd.");
}

main().catch(error => {
  console.error(
    "Fout:",
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
