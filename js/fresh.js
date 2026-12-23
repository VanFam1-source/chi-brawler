"use strict";
// ============================================================
//  CHI BRAWLERS — fresh: never play yesterday's version.
//  GitHub Pages tells browsers to keep every file for 10 minutes, so
//  someone who opened the game just before an update kept seeing the
//  old roster. Right after the page opens, this asks the server whether
//  anything it loaded has changed (unchanged files cost a few bytes each).
//  If so it reloads once, but only in the first seconds and never
//  mid-fight or while someone is typing; later than that, the new files
//  are simply there next time.
// ============================================================
(() => {
  const KEY = 'cb_fresh', born = performance.now(), tag = r => r.headers.get('etag') || r.headers.get('last-modified');
  const busy = () => performance.now() - born > 10000 || (document.activeElement && document.activeElement.tagName === 'INPUT') ||
    (typeof mode === 'string' && mode !== 'title' && !/^\/.*\/(couch|bet|betnight)\//.test(location.pathname));
  async function changed(u){
    try {
      const had = await fetch(u, { cache:'force-cache' }), now = await fetch(u, { cache:'no-cache' });
      await Promise.all([had.arrayBuffer(), now.arrayBuffer()]); // read to the end so the browser saves the new copy
      return had.ok && now.ok && !!tag(now) && tag(had) !== tag(now);
    } catch (e) { return false; } // offline or blocked: play what we have
  }
  window.addEventListener('load', async () => {
    const here = location.origin + '/', files = new Set([location.href.split('#')[0]]);
    for (const e of performance.getEntriesByType('resource')) if (e.name.startsWith(here)) files.add(e.name);
    const news = (await Promise.all([...files].map(changed))).some(Boolean);
    let last = 0; try { last = +sessionStorage.getItem(KEY) || 0; sessionStorage.setItem(KEY, news ? Date.now() : last); } catch (e) { return; }
    if (news && Date.now() - last > 60000 && !busy()) location.reload();
  });
})();
