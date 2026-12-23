import { FIREBASE_SCRIPTS, FirebaseOptions, LOAD_FAILED } from '@/components/auth/phoneAuth';

/** Messages the page posts to the app. `id` is the request being answered. */
export interface PageMessage {
  type?: 'ready' | 'load-failed' | 'sent' | 'verified' | 'error';
  id?: number;
  code?: string;
  idToken?: string;
}

/** The page PhoneVerifier runs in a WebView: Firebase Phone Auth with an invisible reCAPTCHA. */
export function phoneVerifierPage(options: FirebaseOptions, colors: { background: string; text: string }): string {
  // JSON inside a <script>: escape "<" so no value can close the tag.
  const config = JSON.stringify(options).replace(/</g, '\\u003c');
  const failed = `post({type:'load-failed', code:'${LOAD_FAILED}'})`;
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;height:100%;background:${colors.background};color:${colors.text};font-family:sans-serif}
p{margin:0;padding:48px 24px;text-align:center;font-size:15px}</style>
</head><body>
<p>Checking that you are not a robot…</p>
<script>
var auth, confirmation, verifier;
function post(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
function fail(id, e){ post({type:'error', id:id, code:(e && e.code) || ''}); }
function start(){
  try {
    firebase.initializeApp(${config});
    auth = firebase.auth();
    auth.languageCode = 'en';
    auth.setPersistence(firebase.auth.Auth.Persistence.NONE).then(function(){ post({type:'ready'}); }, function(){ ${failed}; });
  } catch (e) { ${failed}; }
}
function sendCode(id, phone){
  try {
    if (verifier) { try { verifier.clear(); } catch (e) {} }
    var box = document.createElement('div');
    document.body.appendChild(box);
    verifier = new firebase.auth.RecaptchaVerifier(box, {size:'invisible'});
    auth.signInWithPhoneNumber(phone, verifier).then(function(c){ confirmation = c; post({type:'sent', id:id}); })
      .catch(function(e){ fail(id, e); });
  } catch (e) { fail(id, e); }
}
function confirmCode(id, code){
  if (!confirmation) { fail(id, {code:'auth/missing-verification-id'}); return; }
  confirmation.confirm(code).then(function(r){ return r.user.getIdToken(); }).then(function(t){
    confirmation = null;
    var done = function(){ post({type:'verified', id:id, idToken:t}); };
    auth.signOut().then(done, done);
  }).catch(function(e){ fail(id, e); });
}
</script>
<script src="${FIREBASE_SCRIPTS[0]}" onerror="${failed}"></script>
<script src="${FIREBASE_SCRIPTS[1]}" onload="start()" onerror="${failed}"></script>
</body></html>`;
}
