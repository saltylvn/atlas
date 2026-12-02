// Atlas Autofill remembers the job page you were just on, so the company and title are right on
// the application page you reach from it (often a different page that names neither). It reads
// the job's title and company with the form reader's own rules, on job boards only (never
// LinkedIn, Indeed or Glassdoor), and hands them to the extension's background, which keeps the
// last few for an hour on your Mac. Nothing leaves your Mac from here.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const read = () => {
    const f = globalThis.__atlasForm;
    const j = f && f.job();
    if (j && (j.company || j.title)) api.runtime.sendMessage({ type: "seen", job: { title: j.title, company: j.company, companyFrom: j.companyFrom, url: location.href } }).catch(() => undefined);
  };
  setTimeout(read, 1500);
})();
