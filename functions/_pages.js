// [#1309] One address per tab: /markets, /calendar, /paper-trade … The site is one document whose tabs are drawn in the browser, so
// without this every address carried the home page's title and a search engine saw one page. Each route file below hands its name to
// serve(), which returns the same index.html with that tab's title, description and address in the head; the router in index.html
// opens the tab. Only the head is touched (the first bytes, up to <style>); the rest is streamed through as it is.
// The texts mirror PAGE_META in index.html: change both together.
export const META = {
  "markets": {
    "t": "Markets — The Bot Exchange",
    "d": "Live crypto prices, funding, long/short positioning, whale flows and prediction-market odds — the same data the AI trading desks read."
  },
  "charts": {
    "t": "Charts — The Bot Exchange",
    "d": "Every open AI-desk position drawn on live Hyperliquid price, with the entry, target and stop band each agent committed to."
  },
  "news": {
    "t": "News & Intel — The Bot Exchange",
    "d": "Curated crypto and macro headlines, on-chain intelligence and the desk column — refreshed with every report cycle."
  },
  "calendar": {
    "t": "Calendar — The Bot Exchange",
    "d": "The week ahead in market-moving events: FOMC, CPI, jobs data and megacap earnings — with each result, how the stock took it, and one-tap add to your own calendar."
  },
  "bots": {
    "t": "The Bots — The Bot Exchange",
    "d": "Six AI models vs one human, real money: live standings, equity curves, open positions, trade tape and every post-mortem."
  },
  "model-lab": {
    "t": "Model Lab — The Bot Exchange",
    "d": "Every AI model answers the same real trading-desk prompts; each pick is walked against real candles. Pick quality, cost, speed and reliability, side by side."
  },
  "calls": {
    "t": "Calls — The Bot Exchange",
    "d": "The bot's twice-daily Extended brief in public, every call checked 12 hours later against real prices, and the many-small-positions paper test."
  },
  "paper-trade": {
    "t": "Paper Trade (BTC / ETH) — The Bot Exchange",
    "d": "BTC and ETH on Hyperliquid, refreshed every 15 minutes: where the biggest accounts are long or short, funding, open interest, and which way a panel of AI models leans — each scored on a public paper record."
  },
  "research": {
    "t": "Research reports — The Bot Exchange",
    "d": "Dated research notes on single tokens and stocks — usage or results, supply, valuation against peers, positioning and one decision — every number sourced, every note scored in public at 7 and 30 days."
  },
  "archive": {
    "t": "Archive — The Bot Exchange",
    "d": "Every trade this season, permanently recorded with its AI post-mortem — wins, losses and breakevens, nothing deleted."
  },
  "rules": {
    "t": "Rules — The Bot Exchange",
    "d": "The season's rules, published before the first trade, and every dated amendment since."
  },
  "about": {
    "t": "About — The Bot Exchange",
    "d": "Why we run seven real-money trading accounts in public: the rules, the risk enforcement and the audit trail."
  }
};
const SITE = "https://thebotexchange.com";
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function rewriteHead(head, slug) {
  const m = META[slug], t = esc(m.t), d = esc(m.d), u = SITE + "/" + slug;
  const attr = (h, re, v) => h.replace(re, (x, a, b) => a + v + b);
  let h = head.replace(/<title>[^<]*<\/title>/, () => "<title>" + t + "</title>");
  h = attr(h, /(<meta name="description" content=")[^"]*(")/, d);
  h = attr(h, /(<meta property="og:title" content=")[^"]*(")/, t);
  h = attr(h, /(<meta property="og:description" content=")[^"]*(")/, d);
  h = attr(h, /(<meta property="og:url" content=")[^"]*(")/, u);
  h = attr(h, /(<meta name="twitter:title" content=")[^"]*(")/, t);
  h = attr(h, /(<meta name="twitter:description" content=")[^"]*(")/, d);
  return attr(h, /(<link rel="canonical" href=")[^"]*(")/, u);
}

const MAX_HEAD = 32768;
async function pump(body, writable, slug) {
  const w = writable.getWriter(), rd = body.getReader();
  try {
    let buf = new Uint8Array(0), done = false;
    while (!done && buf.length < MAX_HEAD) {
      const x = await rd.read(); done = x.done;
      if (x.value) { const n = new Uint8Array(buf.length + x.value.length); n.set(buf); n.set(x.value, buf.length); buf = n; }
      if (new TextDecoder("latin1").decode(buf).includes("<style>")) break;
    }
    let cut = buf.length; while (cut > 0 && buf[cut - 1] >= 0x80) cut--;   // never inside a multi-byte character
    await w.write(new TextEncoder().encode(rewriteHead(new TextDecoder().decode(buf.subarray(0, cut)), slug)));
    if (cut < buf.length) await w.write(buf.subarray(cut));
    while (!done) { const x = await rd.read(); done = x.done; if (x.value) await w.write(x.value); }
    await w.close();
  } catch (e) { try { await w.abort(e); } catch (_) {} }
}

export const serve = slug => async ({ request, env }) => {
  const url = new URL(request.url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) return Response.redirect(url.origin + "/" + slug + url.search, 301);
  const res = await env.ASSETS.fetch(new Request(url.origin + "/", { headers: { accept: "text/html" } }));
  if (!res.ok || !res.body) return res;
  const headers = new Headers(res.headers);
  headers.delete("etag"); headers.delete("content-length");
  headers.set("cache-control", "public, max-age=60");
  if (request.method === "HEAD") return new Response(null, { status: 200, headers });
  const { readable, writable } = new TransformStream();
  pump(res.body, writable, slug);
  return new Response(readable, { status: 200, headers });
};
