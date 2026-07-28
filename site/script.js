const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
const lowMotion = reducedMotion.matches || connection?.saveData === true;
const revealTargets = [...document.querySelectorAll('main > section, .hero-copy, .product-stage')];
const toast = document.querySelector('[data-toast]');
const checksum = document.querySelector('[data-checksum]');
const copyButton = document.querySelector('[data-copy-checksum]');
let toastTimer;

if ('IntersectionObserver' in window && !lowMotion) {
  document.documentElement.classList.add('reveal-enhanced');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting && entry.boundingClientRect.top >= innerHeight) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });

  revealTargets.forEach((target) => {
    target.classList.add('reveal-target');
    observer.observe(target);
  });
} else {
  document.documentElement.classList.add('is-motion-off');
  revealTargets.forEach((target) => target.classList.add('is-visible'));
}

function showToast(message) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
}

copyButton?.addEventListener('click', async () => {
  const value = checksum?.textContent?.trim();
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) {
    showToast('当前没有可复制的校验值');
    return;
  }

  try {
    await navigator.clipboard.writeText(value);
    copyButton.textContent = '已复制';
    showToast('SHA-256 已复制');
    setTimeout(() => { copyButton.textContent = '复制'; }, 1600);
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(checksum);
    selection?.removeAllRanges();
    selection?.addRange(range);
    showToast('校验值已选中，请手动复制');
  }
});

document.querySelectorAll('[data-download]').forEach((link) => {
  link.addEventListener('click', () => showToast('正在前往 GitHub 下载…'));
});

if (!lowMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${-y * 2.2}deg) rotateY(${x * 2.8}deg) translateY(-2px)`;
    }, { passive: true });
    card.addEventListener('pointerleave', () => {
      card.style.removeProperty('transform');
    }, { passive: true });
  });
}

document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('is-page-hidden', document.hidden);
});
