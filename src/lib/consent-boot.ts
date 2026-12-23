import { CONSENT_COOKIE, CONSENT_MAX_AGE_DAYS, CONSENT_VERSION } from "./consent";

/**
 * Runs before first paint and says on <html> whether the cookie banner is
 * needed, so the banner can be in the server HTML: mounted at hydration it was
 * /contact's LCP element, at 4.1s on a phone.
 *
 * - `data-consent="ask"`: no valid choice. The banner takes its place at once,
 *   unseen and inert, and ConsentShell fades it in after BANNER_DELAY_MS.
 * - `data-consent="decided"`: a current choice, or Do Not Track / Global
 *   Privacy Control. Hidden, so a returning visitor never sees it flash.
 * - none: JavaScript is off, so its buttons cannot work; hidden, and
 *   /cookie-preferences is the route.
 *
 * readConsentState() and hasOptOutSignal() restated in ES5, as it runs before
 * any bundle; src/lib/__tests__/consent-boot.test.ts runs it against every case
 * they handle. Anything unexpected leaves no attribute, and the banner appears
 * at hydration, never wrongly hidden.
 */
export const CONSENT_BOOT_SCRIPT = [
  "(function(){try{",
  "var d=document.documentElement,ask=true,v=null;",
  "var parts=document.cookie.split(';');",
  "for(var i=0;i<parts.length;i++){",
  "var p=parts[i].replace(/^\\s+|\\s+$/g,''),e=p.indexOf('=');",
  // Undecodable or unparseable is absent, and absent means ask.
  `if(e>0&&p.slice(0,e)===${JSON.stringify(CONSENT_COOKIE)}){try{v=decodeURIComponent(p.slice(e+1));}catch(q){v=null;}break;}`,
  "}",
  "var r=null;if(v){try{r=JSON.parse(v);}catch(q){r=null;}}",
  "if(r){",
  "if(r&&typeof r==='object'&&typeof r.version==='string'&&typeof r.timestamp==='string'",
  "&&typeof r.analytics==='boolean'&&(r.basis==='explicit'||r.basis==='signal')){",
  "var t=Date.parse(r.timestamp);",
  `if(!isNaN(t)&&(Date.now()-t)/86400000<${CONSENT_MAX_AGE_DAYS}&&r.version===${JSON.stringify(CONSENT_VERSION)})ask=false;`,
  "}}",
  "var n=navigator,x=n.doNotTrack;",
  "if(x==null)x=n.msDoNotTrack;if(x==null)x=window.doNotTrack;",
  "if(n.globalPrivacyControl===true||x==='1'||x==='yes')ask=false;",
  "d.setAttribute('data-consent',ask?'ask':'decided');",
  // Silent: a throw leaves no attribute, so the banner shows at hydration, the
  // safe side. It runs in <head> before any bundle, where nothing could send a
  // log on, and a console line would only reach the visitor's own devtools.
  "}catch(err){}})();",
].join("");
