const viewer = document.querySelector('dialog');
const image = viewer.querySelector('.viewer-image');
const title = viewer.querySelector('h2');
let trigger;
for (const link of document.querySelectorAll('a.enlarge')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !viewer.showModal) return;
    event.preventDefault();
    trigger = link;
    image.src = link.href;
    image.alt = link.querySelector('img')?.alt || link.closest('figure')?.querySelector('img')?.alt || 'Original S-Match image';
    title.textContent = image.alt;
    viewer.querySelector('.original-link').href = link.href;
    viewer.showModal();
    document.body.classList.add('viewing');
  });
}
viewer.querySelector('button').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
viewer.addEventListener('close', () => { document.body.classList.remove('viewing'); trigger?.focus(); });
