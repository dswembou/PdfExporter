export interface CanvasAccessState {
  published?: boolean;
  workflow_state?: string;
  state?: string;
  locked_for_user?: boolean;
  hidden_for_user?: boolean;
  access_restricted_by_date?: boolean;
  lock_info?: unknown;
}

export interface CanvasFileAccessState extends CanvasAccessState {
  locked?: boolean;
  hidden?: boolean;
}

export interface CanvasExportPolicy {
  readonly mode: "published-only" | "development-unpublished";
  allowsCourse(value: CanvasAccessState): boolean;
  allowsContent(value: CanvasAccessState): boolean;
  allowsFile(
    value: CanvasFileAccessState,
    context?: "module-item" | "embedded-image"
  ): boolean;
}

function isAccessDenied(value: CanvasAccessState): boolean {
  return [
    value.locked_for_user,
    value.hidden_for_user,
    value.access_restricted_by_date
  ].some(flag => flag !== undefined && flag !== false) ||
    value.state === "locked" ||
    value.lock_info != null;
}

export function createCanvasExportPolicy(
  baseUrl: string,
  courseId: string,
  mode = "published-only",
  nodeEnv = process.env.NODE_ENV
): CanvasExportPolicy {
  if (mode !== "published-only" && mode !== "development-unpublished") {
    throw new Error("Onbekende Canvas-exportmodus.");
  }
  if (nodeEnv === "production") {
    throw new Error(
      "Productie-export is geblokkeerd totdat afzonderlijke OAuth-/gebruikersautorisatie is goedgekeurd."
    );
  }
  const development = mode === "development-unpublished";
  if (development && (
    new URL(baseUrl).origin !== "https://mboutrecht.instructure.com" ||
    courseId !== "654"
  )) {
    throw new Error(
      "Ongepubliceerde ontwikkelinhoud is uitsluitend toegestaan voor testcursus 654 buiten productie."
    );
  }
  return {
    mode,
    allowsCourse(value) {
      return !isAccessDenied(value) && (
        value.workflow_state === "available" ||
        (development && value.workflow_state === "unpublished")
      );
    },
    allowsContent(value) {
      return !isAccessDenied(value) && (
        value.published === true ||
        (development && value.published === false)
      );
    },
    allowsFile(value, context = "module-item") {
      // Bestanden hebben geen published-vlag. Ontbrekende
      // zichtbaarheid is geen bewijs dat downloaden is toegestaan.
      return !isAccessDenied(value) &&
        value.locked === false &&
        (value.hidden === false ||
          (context === "embedded-image" && value.hidden === true)) &&
        value.locked_for_user === false &&
        value.hidden_for_user === false;
    }
  };
}
