// Live certificate preview: mirror form inputs and show selected logo
(function () {
  function $(s, root = document) { return root.querySelector(s); }

  document.addEventListener('DOMContentLoaded', () => {
    const nameInput = document.getElementById('name');
    const courseInput = document.getElementById('course');
    const dateInput = document.getElementById('date');
    const logoInput = document.getElementById('logo');
    const scoreInput = document.getElementById('score');
    const positionInput = document.getElementById('position');
    const customTextInput = document.getElementById('customText');

    const previewName = document.getElementById('preview-name');
    const previewCourse = document.getElementById('preview-course');
    const previewDate = document.getElementById('preview-date');
    const logoPreview = document.getElementById('logo-preview');
    const previewStats = document.getElementById('preview-stats');
    const previewCustom = document.getElementById('preview-custom');
    const previewProse = document.getElementById('preview-prose');

    function updateAll() {
      if (previewName) previewName.textContent = nameInput.value || 'Recipient Name';

      const course = courseInput.value || 'Course Name';
      if (previewCourse) previewCourse.innerHTML = `For successfully completing <strong>${escapeHtml(course)}</strong>`;

      if (previewDate) previewDate.textContent = 'Date: ' + (dateInput.value || '--/--/----');

      // Stats: Score / Position
      let statsHtml = '';
      if (scoreInput && scoreInput.value) {
        statsHtml += `<span>Score: <strong>${escapeHtml(scoreInput.value)}</strong></span>`;
      }
      if (positionInput && positionInput.value) {
        statsHtml += `<span>Position: <strong>${escapeHtml(positionInput.value)}</strong></span>`;
      }
      if (previewStats) previewStats.innerHTML = statsHtml;

      // Custom Text
      if (customTextInput && customTextInput.value.trim()) {
        if (previewCustom) {
          previewCustom.style.display = 'block';
          previewCustom.textContent = customTextInput.value;
        }
        if (previewProse) previewProse.style.display = 'none';
      } else {
        if (previewCustom) previewCustom.style.display = 'none';
        if (previewProse) previewProse.style.display = 'block';
      }
    }

    // helper to set hidden inputs for logo position
    const logoXInput = document.getElementById('logoX');
    const logoYInput = document.getElementById('logoY');

    function setLogoPosition(x, y) {
      if (logoXInput) logoXInput.value = Math.round(x);
      if (logoYInput) logoYInput.value = Math.round(y);
    }

    function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

    [nameInput, courseInput, dateInput, scoreInput, positionInput, customTextInput].forEach(el => {
      if (el) el.addEventListener('input', updateAll);
    });

    if (logoInput) {
      logoInput.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) { logoPreview.innerHTML = ''; return; }
        const reader = new FileReader();
        reader.onload = () => {
          logoPreview.innerHTML = `<img id="_logo_img" src="${reader.result}" alt="logo" style="max-width:140px; max-height:70px; object-fit:contain; touch-action:none; cursor:grab;"/>`;
          makeLogoDraggable();
          // set default hidden inputs if not set
          const left = 60;
          const top = 60;
          setLogoPosition(left, top);
          const img = document.getElementById('_logo_img');
          if (img) { img.style.position = 'absolute'; img.style.left = left + 'px'; img.style.top = top + 'px'; }
        };
        reader.readAsDataURL(f);
      });
    }

    // Draggable Logic
    function makeLogoDraggable() {
      const container = document.querySelector('.certificate-preview .cert');
      if (!container) return;
      const img = document.getElementById('_logo_img');
      if (!img) return;

      img.style.position = 'absolute';
      // read initial styles if present

      let dragging = false;
      let startX = 0, startY = 0, origLeft = 0, origTop = 0;

      function onDown(e) {
        e.preventDefault();
        dragging = true;
        img.style.cursor = 'grabbing';
        startX = e.touches ? e.touches[0].clientX : e.clientX;
        startY = e.touches ? e.touches[0].clientY : e.clientY;
        origLeft = parseFloat(img.style.left || 60);
        origTop = parseFloat(img.style.top || 60);
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onUp);
      }

      function onMove(e) {
        if (!dragging) return;
        e.preventDefault();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const dx = clientX - startX;
        const dy = clientY - startY;

        let nx = origLeft + dx;
        let ny = origTop + dy;

        // Constrain
        const maxX = container.clientWidth - img.clientWidth;
        const maxY = container.clientHeight - img.clientHeight;
        nx = Math.max(0, Math.min(maxX, nx));
        ny = Math.max(0, Math.min(maxY, ny));

        img.style.left = nx + 'px';
        img.style.top = ny + 'px';
      }

      function onUp() {
        if (!dragging) return;
        dragging = false;
        img.style.cursor = 'grab';
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onUp);

        setLogoPosition(parseFloat(img.style.left), parseFloat(img.style.top));
      }

      img.addEventListener('mousedown', onDown);
      img.addEventListener('touchstart', onDown, { passive: false });
    }

    // Initial update
    updateAll();
  });
})();
