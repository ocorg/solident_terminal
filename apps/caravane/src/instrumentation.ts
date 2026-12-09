// Runs once when the server starts: checks the auto-wipe date now, then every 10 minutes,
// so the data is erased 48 h after the caravan even if nobody opens the app.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { db, laptopKey } = await import('./lib/db')
  laptopKey() // created now, so the launcher can read data/ordinateur.key as soon as the server answers
  const check = () => {
    try {
      db()
    } catch (e) {
      console.error('[caravane] Vérification de l’effacement automatique impossible', e)
    }
  }
  check()
  setInterval(check, 10 * 60_000).unref()
}
