const verifierKey = 'openreign.openrouter.verifier'

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

// PKCE. Opens OpenRouter in a popup that returns to this page with ?code=
export async function signInWithOpenRouter(): Promise<string> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  localStorage.setItem(verifierKey, verifier)
  const callback = `${location.origin}${location.pathname}?openrouter=1`
  const url = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callback)}&code_challenge=${challenge}&code_challenge_method=S256`
  const popup = window.open(url, 'openrouter', 'width=520,height=720')
  if (!popup) throw new Error('the browser blocked the sign-in window')
  const code = await new Promise<string>((resolve, reject) => {
    const timer = setInterval(() => {
      if (popup.closed) {
        clearInterval(timer)
        reject(new Error('sign-in window closed'))
      }
    }, 500)
    window.addEventListener('message', function listen(e: MessageEvent) {
      if (e.origin !== location.origin || e.data?.type !== 'openrouter') return
      window.removeEventListener('message', listen)
      clearInterval(timer)
      resolve(String(e.data.code))
    })
  })
  const res = await fetch('https://openrouter.ai/api/v1/auth/keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: localStorage.getItem(verifierKey), code_challenge_method: 'S256' }),
  })
  localStorage.removeItem(verifierKey)
  if (!res.ok) throw new Error(`OpenRouter refused the sign-in (${res.status})`)
  const body = (await res.json()) as { key: string }
  return String(body.key)
}

// in the popup: hand the code to the opener and close. Returns true when this page is the popup.
export function finishOpenRouterSignIn(): boolean {
  const query = new URLSearchParams(location.search)
  const code = query.get('code')
  if (!query.has('openrouter') || !code || !window.opener) return false
  window.opener.postMessage({ type: 'openrouter', code }, location.origin)
  window.close()
  return true
}
