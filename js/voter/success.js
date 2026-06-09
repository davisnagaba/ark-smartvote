export async function renderSuccess(app, onDone) {
  app.innerHTML = await fetch('pages/voter/success.html', { cache: 'no-store' }).then(r => r.text());
  let remaining = 3;
  const counter = document.querySelector('#successCountdown');
  const interval = setInterval(() => {
    remaining -= 1;
    if (counter) counter.textContent = String(Math.max(remaining, 0));
    if (remaining <= 0) {
      clearInterval(interval);
      onDone();
    }
  }, 1000);
}
