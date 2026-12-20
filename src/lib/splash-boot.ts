/** The sessionStorage key that marks the splash as seen in this tab. */
export const SPLASH_SEEN_KEY = "smarthaus-splash";

/**
 * How long the page may take before the loader shows itself. A page ready
 * sooner never shows it: the page's own ground gives way to the page, with no
 * fade, as any page arrives. Half a second is about where a wait starts to
 * read as one (Shivanshu, 2026-12-12: a loader that guards slow devices and
 * goes away for fast ones).
 */
export const SPLASH_GRACE_MS = 500;

/** Once the loader has shown itself it stays this long at least, so it never flickers. */
export const SPLASH_HOLD_MS = 400;

/**
 * And it never covers the page longer than this, however the page is doing.
 * The page's words are in its HTML, so past five seconds they serve a visitor
 * better than a cover over them, even with pictures still arriving.
 */
export const SPLASH_MAX_MS = 5000;

/** The fade, in step with --splash-exit in Splash.module.scss. */
export const SPLASH_EXIT_MS = 320;

/**
 * The addresses whose page opens on a dark ground: the homepage, in both
 * languages, under its dark hero. The splash takes that ground there, decided
 * here from the address rather than by the stylesheet finding the hero,
 * because the hero is some 18KB of gzipped HTML into the page, past the first
 * round trip, and a slow connection painted the light ground before it
 * arrived. e2e/splash.spec.ts holds this to the hero's own colour.
 */
export const SPLASH_DARK_PATHS = ["/", "/ar"];

/**
 * The loader's script: the first thing in <head>, beside the consent boot.
 *
 * It decides, before anything paints, whether this load gets the splash, and
 * says so on <html> as `data-splash`:
 *
 * - `show`: the first full load in this tab. The splash, which is in the
 *   server HTML but hidden by default, covers the page from the first paint,
 *   as the page's plain ground: nothing of the loader shows yet. The ground
 *   is dark on the SPLASH_DARK_PATHS (`data-splash-ground`).
 * - `skip`: the tab has seen it. A reload or a link opened in the same tab
 *   never shows it twice, and soft navigations never re-render the root
 *   layout, so they never reach this at all. Until the HTML is all in it is
 *   `parsing`, which holds the homepage's opening as `show` does: a slow
 *   device parses the page in passes, and each piece's animation started
 *   when its pass was styled, the nav and the bar some frames before the
 *   CTAs and the strip they arrive with (found 2026-12-12, on CI's phones).
 * - no attribute: JavaScript is off, or storage is blocked. The splash stays
 *   hidden: without the script nothing could take it down again, and without
 *   storage it would show on every load.
 *
 * Then it waits for the page to be ready on this device, which is four
 * things, each measured rather than timed (Shivanshu, 2026-12-12: the loader
 * that waited for every picture on the page, and held a ready page for a set
 * minimum, was a timer, not a loader):
 *
 * - the HTML is all in (DOMContentLoaded);
 * - the stylesheets are in, and the fonts they lay the page out with have
 *   loaded (document.fonts, read after a layout, which is what asks for
 *   them);
 * - every picture on the first screen has decoded: each <img> an
 *   IntersectionObserver finds on screen, so a clipped menu's pictures do not
 *   count, and each picture the page preloads for its stylesheet (the hero's
 *   ground), never the pictures further down;
 * - the page has hydrated, so its controls answer: SplashReady sets
 *   `data-hydrated` on <html> once React has run its effects.
 *
 * It leaves on a frame drawn after all four. On a fast device and connection
 * that is inside SPLASH_GRACE_MS, and it goes at once, with no fade, having
 * shown nothing but the ground. Past the grace the loader shows itself
 * (`data-splash-busy`): the mark, and a bar and count that read the share of
 * those checks done, never a clock. It then stays SPLASH_HOLD_MS at least, so
 * it never flickers, completes the bar and fades (`leaving`, then `done`). At
 * SPLASH_MAX_MS it leaves regardless. Under prefers-reduced-motion the bar
 * steps to each share instead of easing.
 *
 * It also sets `data-intro` on every full load, splash or not: the homepage's
 * opening sequence plays only while it is there (HomeHero.module.scss, "The
 * opening"), and StripControls takes it off once the opening has played.
 *
 * ES5, because it runs before any bundle, and Date.now rather than
 * performance.now so the unit suite's fake clock drives it.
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
  // Every frame while the loader is up, so it may touch nothing but the loader:
  // the number goes on the splash, not on <html>, whose custom properties every
  // element inherits, and the count changes inside its own text node, since a
  // node put in or taken out has every :has() on the page asked again. Either
  // one restyled the whole page 60 times a second (2026-12-20).
  "function paint(v){var b=document.getElementById('splash'),n=document.getElementById('splash-pct');",
  "if(b)b.style.setProperty('--splash-progress',String(v));",
  "if(n&&n.firstChild)n.firstChild.data=String(Math.round(v*100));}",
  // Unseen, it goes at once; seen, the bar completes and it fades.
  "function leave(){if(end)return;end=true;",
  "try{if(!busy){done();return;}paint(1);d.setAttribute('data-splash','leaving');setTimeout(done,EXIT);}catch(err){done();}}",
  // The cap comes first, on a timer of its own, so neither a starved frame in
  // a background tab nor anything below throwing can hold the page.
  "setTimeout(leave,MAX);",
  "try{",
  "still=!!(w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches);",
  // All in: leave on a frame drawn with it, and not before the loader, if it
  // showed, has been up HOLD.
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
  // The fonts, once the stylesheets that name them are in, and after a
  // layout, which is what asks for them: before either, fonts.ready answers
  // at once with nothing loading.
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
