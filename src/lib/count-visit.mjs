// Visit counter for the small redirect pages (Redirect.astro, scripts/cv-link.mjs). They move on at once, before the normal
// GoatCounter script could load, so this sends the same data itself; the browser delivers it even after the page is gone.
// It must never stop the redirect: everything is inside try/catch, and the redirect comes after it in the same script.
// The same exceptions as in GoatCounter's own script: a browser with #toggle-goatcounter, and local previews.

/** @param {string} code GoatCounter site code; empty = no counter. @returns {string} inline JavaScript, or ''. */
export function countVisit(code) {
  if (!/^[a-z0-9-]+$/.test(code || '')) return '';
  return "try{if(localStorage.getItem('skipgc')!=='t'&&!/^(localhost$|127\\.)/.test(location.hostname)){var e=encodeURIComponent;"
    + `navigator.sendBeacon('https://${code}.goatcounter.com/count?p='+e(location.pathname)+'&t='+e(document.title)`
    + "+(document.referrer?'&r='+e(document.referrer):'')+'&s='+screen.width+(navigator.webdriver?'&b=153':'')"
    + "+'&rnd='+Math.random().toString(36).slice(2,7))}}catch(x){}";
}
