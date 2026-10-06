(() => {
  const target = document.body?.dataset.shifthueRedirect
  if (!target) return

  try {
    const url = new URL(target, window.location.origin)
    if (url.origin !== window.location.origin) return
    window.location.replace(url.toString())
  } catch {
    // Keep the visible fallback link usable if the redirect target is malformed.
  }
})()
