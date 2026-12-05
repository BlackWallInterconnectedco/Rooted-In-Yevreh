(() => {
  'use strict';
  // A Formspree form ID is public and is not a password or API key.
  // Configure and verify the recipient in Formspree before setting an ID.
  const defaultFormId = '';
  const perFormId = Object.freeze({ meeting: '', contact: '', subscribe: '' });
  const success = Object.freeze({
    meeting: 'Meeting request received. Your meeting is not booked until confirmed.',
    contact: 'Message received. Thank you for reaching out.',
    subscribe: 'Your request for updates was received.'
  });
  for (const form of document.querySelectorAll('[data-site-form]')) {
    const kind = form.dataset.siteForm;
    if (!Object.hasOwn(success, kind)) continue;
    const status = form.querySelector('[role="status"]');
    const button = form.querySelector('button[type="submit"]');
    const formId = perFormId[kind] || defaultFormId;
    let busy = false;
    const endpoint = /^[a-z0-9]{5,32}$/.test(formId)
      ? 'https://formspree.io/f/' + formId : '';
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!endpoint || busy || !form.reportValidity()) return;
      busy = true;
      button.disabled = true;
      form.setAttribute('aria-busy', 'true');
      status.textContent = 'Sending…';
      try {
        const result = await fetch(endpoint, {
          method: 'POST', body: new FormData(form),
          headers: { Accept: 'application/json' }, credentials: 'omit',
          signal: AbortSignal.timeout(12000)
        });
        if (!result.ok) {
          status.textContent = result.status === 429
            ? 'Too many requests. Please wait before trying again.'
            : 'Your request was not accepted. Your entries are still here.';
          return;
        }
        const receipt = await result.json();
        if (receipt?.ok !== true && receipt?.success !== true) {
          status.textContent = 'We could not confirm receipt. Your entries are still here.';
          return;
        }
        form.reset();
        status.textContent = success[kind];
      } catch {
        status.textContent = 'We could not confirm receipt. Your entries are still here.';
      } finally {
        busy = false;
        button.disabled = false;
        form.removeAttribute('aria-busy');
      }
    });
    if (!endpoint) continue;
    status.textContent = '';
    button.disabled = false;
  }
})();
