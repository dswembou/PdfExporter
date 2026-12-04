// Lokale printvertaling van het MBO Utrecht/Drieam-bannerpatroon.
// Alleen bekende klassen; geen CSS, fonts of scripts uit Canvas uitvoeren.
// Referentie: templates.drieam.com/templates/production/mboutrecht/mobile.css
// A4-leskolom valt in het smalle patroon: banner 175 px, titel 18 pt.
export const canvasPrintStyles = `
  .lesson .mbou-template-container .mbou-banner {
    break-inside: avoid;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-title {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    position: relative;
    isolation: isolate;
    min-height: 175px;
    margin-bottom: 0;
    break-inside: avoid;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-title > .mbou-info-top-image,
  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-title > .mbou-info-top-content {
    grid-area: 1 / 1;
    min-width: 0;
    width: 100%;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-image {
    position: relative;
    align-self: stretch;
    min-height: 175px;
    overflow: hidden;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-image > img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    max-width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    margin: 0;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-content {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    padding: 15px 0;
    box-sizing: border-box;
  }

  .lesson .mbou-template-container .mbou-banner
  .mbou-info-top-content h3 {
    display: block;
    max-width: calc(100% - 65px);
    margin: 0 20px 0 45px;
    padding: 15px 40px;
    box-sizing: border-box;
    background: #000;
    color: #fff;
    font-family: Arial, sans-serif;
    font-size: 18pt;
    font-weight: bold;
    line-height: 1.2;
    overflow-wrap: anywhere;
    break-inside: avoid;
  }
`;
