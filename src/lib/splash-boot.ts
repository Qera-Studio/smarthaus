/** The sessionStorage key that marks the splash as seen in this tab. */
export const SPLASH_SEEN_KEY = "smarthaus-splash";

/**
 * A page ready sooner never shows the loader, only its own ground: about where
 * a wait starts to read as one (Shivanshu, 2026-12-12).
 */
export const SPLASH_GRACE_MS = 500;

/** Once the loader has shown itself it stays this long at least, so it never flickers. */
export const SPLASH_HOLD_MS = 400;

/** The cap: the words are in the HTML, and past this they serve better than a cover. */
export const SPLASH_MAX_MS = 5000;

/** The fade, in step with --splash-exit in Splash.module.scss. */
export const SPLASH_EXIT_MS = 320;

/**
 * Pages that open on a dark ground (the homepage's hero). Decided from the
 * address, not by CSS finding the hero, which arrives past the first round
 * trip, so a slow connection painted the light ground first.
 * e2e/splash.spec.ts holds this to the hero's colour.
 */
export const SPLASH_DARK_PATHS = ["/", "/ar"];

/**
 * The loader's script, first in <head> (docs/project-guide.md, "The loading
 * splash"). Before anything paints it sets `data-splash` on <html>:
 *
 * - `show`: the tab's first full load; the splash, hidden by default in the
 *   server HTML, covers the page.
 * - `skip`: the tab has seen it. `parsing` until the HTML is all in, holding
 *   the homepage's opening as `show` does: a slow device styles the page in
 *   passes, and each piece's animation started on its own pass.
 * - none: JavaScript off or storage blocked. Nothing could take it down, or
 *   it would show on every load, so it never shows.
 *
 * It leaves on a frame after four measured checks, not a timer: the HTML
 * parsed; the stylesheets and their fonts; the first screen's pictures
 * decoded; hydration (`data-hydrated`, from SplashReady). Past the grace it
 * shows itself (`data-splash-busy`), then goes `leaving` and `done`.
 *
 * It also sets `data-intro`, which the homepage's opening plays under.
 * ES5, as it runs before any bundle; Date.now so the unit suite's fake clock
 * drives it.
 */
export const SPLASH_BOOT_SCRIPT = [
  "(function(){",
  "var d=document.documentElement,w=window;",
  // Every full load, before the storage check, so a reload plays it too.
  "d.setAttribute('data-intro','');",
  `try{var k=${JSON.stringify(SPLASH_SEEN_KEY)},s=w.sessionStorage;`,
  // Seen: `parsing` holds the opening until the HTML is all in, then `skip`.
  "if(s.getItem(k)){var go=function(){d.setAttribute('data-splash','skip');};",
  "if(document.readyState==='loading'){d.setAttribute('data-splash','parsing');",
  "document.addEventListener('DOMContentLoaded',go);}else go();return;}",
  "s.setItem(k,'1');}catch(err){return;}",
  "d.setAttribute('data-splash','show');",
  `if(${JSON.stringify(SPLASH_DARK_PATHS)}.indexOf(w.location.pathname)>-1)d.setAttribute('data-splash-ground','dark');`,
  `var GRACE=${SPLASH_GRACE_MS},HOLD=${SPLASH_HOLD_MS},MAX=${SPLASH_MAX_MS},EXIT=${SPLASH_EXIT_MS},`,
  // Two checks to begin with, the HTML and hydration; the first screen's
  // pictures and fonts join once the HTML is in and they can be known.
  "t0=Date.now(),end=false,ready=false,busy=0,known=false,todo=2,got=0,p=0,still=false;",
  "function done(){d.setAttribute('data-splash','done');}",
  // Runs every frame, so it touches only the loader: a property on <html> is
  // inherited by every element, and a node added or removed re-asks every :has().
  // Either restyled the whole page 60 times a second.
  "function paint(v){var b=document.getElementById('splash'),n=document.getElementById('splash-pct');",
  "if(b)b.style.setProperty('--splash-progress',String(v));",
  "if(n&&n.firstChild)n.firstChild.data=String(Math.round(v*100));}",
  // Unseen, it goes at once; seen, the bar completes and it fades.
  "function leave(){if(end)return;end=true;",
  "try{if(!busy){done();return;}paint(1);d.setAttribute('data-splash','leaving');setTimeout(done,EXIT);}catch(err){done();}}",
  // The cap first, on its own timer: no starved frame or throw below can hold the page.
  "setTimeout(leave,MAX);",
  "try{",
  "still=!!(w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches);",
  // All in: leave on a frame drawn with it, once a loader that showed has been up HOLD.
  "var settle=function(){w.requestAnimationFrame(function(){w.requestAnimationFrame(function(){",
  "var rest=busy?busy+HOLD-Date.now():0;if(rest>0)setTimeout(leave,rest);else leave();});});};",
  "var one=function(){if(end||ready)return;if(++got===todo){ready=true;settle();}};",
  "var target=function(){return known?got/todo:0.25*Math.min(1,(Date.now()-t0)/3000);};",
  "var tick=function(){if(end)return;var t=target();if(t>p)p=still?t:p+(t-p)*0.2;paint(p);w.requestAnimationFrame(tick);};",
  "setTimeout(function(){if(ready||end)return;busy=Date.now();d.setAttribute('data-splash-busy','');paint(0);w.requestAnimationFrame(tick);},GRACE);",
  "var decoded=function(im){if(im.decode)im.decode().then(one,one);",
  "else if(im.complete)one();else{im.addEventListener('load',one);im.addEventListener('error',one);}};",
  "new MutationObserver(function(r,o){if(d.hasAttribute('data-hydrated')){o.disconnect();one();}})",
  ".observe(d,{attributes:true,attributeFilter:['data-hydrated']});",
  "var parsed=function(){",
  // After the stylesheets and a layout, which is what asks for the fonts: before
  // either, fonts.ready answers at once with nothing loading.
  "var fonts=function(){var b=document.body,f=document.fonts;if(b)b.getBoundingClientRect();",
  "if(f&&f.ready)f.ready.then(one,one);else one();};",
  "var css=document.querySelectorAll('link[rel=\"stylesheet\"]'),wait=0,c;",
  "var sheet=function(){if(--wait===0)fonts();};",
  "todo++;for(c=0;c<css.length;c++)if(!css[c].sheet){wait++;css[c].addEventListener('load',sheet);css[c].addEventListener('error',sheet);}",
  "if(!wait)fonts();",
  'var l=document.querySelectorAll(\'link[rel="preload"][as="image"]:not([imagesrcset])\'),i,im;',
  "for(i=0;i<l.length;i++){todo++;im=new Image();im.src=l[i].href;decoded(im);}",
  "var imgs=document.images;",
  "if(!w.IntersectionObserver||!imgs.length){known=true;one();return;}",
  "todo++;var io=new IntersectionObserver(function(es){io.disconnect();var on=[],j;",
  "for(j=0;j<es.length;j++)if(es[j].isIntersecting)on.push(es[j].target);",
  "todo+=on.length;known=true;for(j=0;j<on.length;j++)decoded(on[j]);one();one();});",
  "for(i=0;i<imgs.length;i++)io.observe(imgs[i]);};",
  "if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',parsed);else parsed();",
  "}catch(err){end=true;done();}",
  "})();",
].join("");
