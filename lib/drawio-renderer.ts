// 2026-12-24: Turns draw.io XML into an SVG image in the browser.
//
// Rendering uses the official draw.io viewer script, so diagrams look the same
// as in the draw.io editor. The script and the pasted XML run inside one hidden
// iframe with sandbox="allow-scripts" and no same-origin access: they cannot
// read the LMS session or page. Only the finished SVG comes back, and it is
// shown through <img>, where scripts never run.

const VIEWER_SCRIPT_URL =
  "https://viewer.diagrams.net/js/viewer-static.min.js";
const VIEWER_LOAD_TIMEOUT_MS = 30_000;
const RENDER_TIMEOUT_MS = 15_000;

interface RendererMessage {
  ready?: boolean;
  id?: number;
  svg?: string;
  error?: string;
}

const RENDERER_HTML = `<!doctype html>
<html><head><meta charset="utf-8"></head><body>
<script src="${VIEWER_SCRIPT_URL}"></script>
<script>
  function toDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // An SVG inside <img> cannot load external files, so icons are embedded.
  // Icons whose host blocks cross-origin reads are left as they are.
  async function inlineImages(svg) {
    var ns = "http://www.w3.org/1999/xlink";
    await Promise.all(Array.from(svg.querySelectorAll("image")).map(async function (el) {
      var href = el.getAttributeNS(ns, "href") || el.getAttribute("href") || "";
      if (!href || href.indexOf("data:") === 0) return;
      try {
        var res = await fetch(new URL(href, "https://viewer.diagrams.net/"), {
          signal: AbortSignal.timeout(5000)
        });
        if (!res.ok) return;
        var data = await toDataUrl(await res.blob());
        el.removeAttribute("href");
        el.setAttributeNS(ns, "xlink:href", data);
      } catch (e) {}
    }));
  }

  async function render(xml) {
    var root = mxUtils.parseXml(xml).documentElement;
    var host = document.createElement("div");
    host.style.cssText = "width:1200px;height:900px";
    document.body.appendChild(host);
    try {
      var viewer = new GraphViewer(host, root, {
        highlight: "none", nav: false, resize: false, toolbar: null,
        "check-visible-state": false, "dark-mode": "light"
      });
      var bounds = viewer.graph && viewer.graph.getGraphBounds();
      if (!bounds || !(bounds.width > 0 || bounds.height > 0)) {
        throw new Error("The diagram is empty.");
      }
      var svg = viewer.graph.getSvg("#ffffff", 1, 8, false, null, true, true);
      svg.style.colorScheme = "light";
      await inlineImages(svg);
      return new XMLSerializer().serializeToString(svg);
    } finally {
      host.remove();
    }
  }

  window.addEventListener("message", async function (event) {
    if (event.source !== parent) return;
    var id = event.data.id;
    try {
      parent.postMessage({ id: id, svg: await render(event.data.xml) }, "*");
    } catch (e) {
      parent.postMessage({ id: id, error: String((e && e.message) || e) }, "*");
    }
  });
  parent.postMessage({ ready: typeof GraphViewer === "function" }, "*");
</script>
</body></html>`;

let framePromise: Promise<HTMLIFrameElement> | null = null;
let nextRequestId = 1;
const svgUrlCache = new Map<string, Promise<string>>();

// Waits for the first message from the renderer iframe that `pick` accepts.
function waitForMessage(
  frame: HTMLIFrameElement,
  timeoutMs: number,
  timeoutMessage: string,
  pick: (data: RendererMessage) => boolean
): Promise<RendererMessage> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    const onMessage = (event: MessageEvent<RendererMessage>) => {
      if (event.source !== frame.contentWindow || !pick(event.data)) return;
      cleanup();
      resolve(event.data);
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    window.addEventListener("message", onMessage);
  });
}

function getRendererFrame(): Promise<HTMLIFrameElement> {
  if (framePromise) return framePromise;

  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  // Kept off-screen instead of display:none, which would break text measuring.
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:1200px;height:900px;border:0;visibility:hidden";
  frame.srcdoc = RENDERER_HTML;

  const loadError = "Could not load the draw.io viewer.";
  framePromise = waitForMessage(
    frame,
    VIEWER_LOAD_TIMEOUT_MS,
    loadError,
    (data) => data?.ready !== undefined
  )
    .then((data) => {
      if (!data.ready) throw new Error(loadError);
      return frame;
    })
    .catch((error) => {
      // Start over with a fresh iframe on the next attempt.
      frame.remove();
      framePromise = null;
      throw error;
    });
  document.body.appendChild(frame);
  return framePromise;
}

async function renderToUrl(xml: string): Promise<string> {
  const frame = await getRendererFrame();
  const id = nextRequestId++;
  const reply = waitForMessage(
    frame,
    RENDER_TIMEOUT_MS,
    "Rendering the diagram took too long.",
    (data) => data?.id === id
  );
  frame.contentWindow?.postMessage({ id, xml }, "*");
  const { svg, error } = await reply;
  if (!svg) throw new Error(error || "Could not render the diagram.");
  return URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
}

/** Renders draw.io XML to an image URL. Repeated calls reuse the result. */
export function renderDrawioToUrl(xml: string): Promise<string> {
  const cached = svgUrlCache.get(xml);
  if (cached) return cached;
  const promise = renderToUrl(xml).catch((error) => {
    svgUrlCache.delete(xml);
    throw error;
  });
  svgUrlCache.set(xml, promise);
  return promise;
}

/** Catches broken tags or quotes before a diagram is saved. */
export function isWellFormedXml(xml: string): boolean {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  return doc.getElementsByTagName("parsererror").length === 0;
}
