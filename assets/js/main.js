/* ============================================================
   疯狂的港硕 · CRAZY MASTER — 卡片翻页交互
   1) 卡片叠放翻页（点击 / 滚轮 / 键盘 / 触摸）
   2) 底部导览 + 目录抽屉（精确定位）
   3) 每张卡片的「回首页」
   4) 实机录像播放器
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  var slides = $$('.slide');
  var total = slides.length;
  if (!total) return;

  var stage = $('#stage');
  var cur = 0;
  var wheelLock = 0;
  var isAnimating = false;

  var pad = function (n) { return (n < 10 ? '0' : '') + n; };

  /* ---------- 读取 hash ---------- */
  var fromHash = function () {
    var m = /^#p(\d+)$/.exec(location.hash);
    if (!m) return 0;
    var n = parseInt(m[1], 10) - 1;
    return (n >= 0 && n < total) ? n : 0;
  };
  cur = fromHash();

  /* ---------- 纸面水印编号 ---------- */
  $$('.slide[data-num]').forEach(function (s) {
    var c = s.querySelector('.card');
    if (c) c.dataset.num = s.dataset.num;
  });

  /* ---------- 内容溢出检测（底部渐隐提示） ---------- */
  function checkOverflow() {
    $$('.card__body').forEach(function (b) {
      b.classList.toggle('is-overflow', b.scrollHeight > b.clientHeight + 6);
    });
  }

  /* ---------- 渲染状态 ---------- */
  function paint() {
    slides.forEach(function (s, i) {
      var off = i - cur;
      s.dataset.pos = i === cur ? 'cur' : (off < 0 ? 'prev' : 'next');
      if (off > 0) s.dataset.off = String(Math.min(off, 3));
      else s.removeAttribute('data-off');
      s.classList.toggle('is-active', i === cur);
      if (i === cur) s.removeAttribute('inert');
      else s.setAttribute('inert', '');

      var pg = s.querySelector('.card__pg');
      if (pg) pg.textContent = pad(i + 1) + ' / ' + pad(total);
    });

    var now = slides[cur];
    var title = now ? (now.dataset.title || '') : '';

    var cN = $('#countNow'), cA = $('#countAll');
    if (cN) cN.textContent = pad(cur + 1);
    if (cA) cA.textContent = pad(total);

    var dNo = $('#dockNo'), dName = $('#dockName');
    if (dNo) dNo.textContent = pad(cur);
    if (dName) dName.textContent = title;

    var prog = $('#dockProg');
    if (prog) prog.style.width = (total > 1 ? (cur / (total - 1)) * 100 : 100) + '%';

    ticks.forEach(function (t, i) {
      t.classList.toggle('is-on', i === cur);
      t.classList.toggle('is-read', i < cur);
      t.setAttribute('aria-selected', String(i === cur));
      t.tabIndex = i === cur ? 0 : -1;
    });

    tocItems.forEach(function (t) {
      t.classList.toggle('is-on', parseInt(t.dataset.go, 10) === cur);
    });

    $$('.arrow[data-dir]').forEach(function (b) {
      var d = parseInt(b.dataset.dir, 10);
      var dead = d < 0 ? cur === 0 : cur === total - 1;
      b.disabled = dead;
      b.setAttribute('aria-disabled', String(dead));
    });

    if (slides[cur]) slides[cur].scrollTop = 0;

    // 离开实机页时暂停录像
    if (vid && !vid.paused && videoSlide !== cur) vid.pause();

    checkOverflow();
  }

  function go(n, silent) {
    n = Math.max(0, Math.min(total - 1, n));
    if (n === cur) return;
    var jump = Math.abs(n - cur) > 1;
    if (stage) {
      stage.dataset.dir = n > cur ? 'fwd' : 'back';
      // 跨页直达：不做整串卡片的位移动画
      if (jump) stage.dataset.jump = '1';
    }
    cur = n;
    paint();
    if (jump && stage) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { delete stage.dataset.jump; });
      });
    }
    if (!silent) {
      try { history.replaceState(null, '', '#p' + (cur + 1)); } catch (e) { /* file:// 下忽略 */ }
    }
  }

  /* ---------- 底部导览刻度 ---------- */
  var rail = $('#dockRail');
  var ticks = [];
  if (rail) {
    slides.forEach(function (s, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'dock__tick';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', '第 ' + (i + 1) + ' 页：' + (s.dataset.title || ''));
      b.setAttribute('aria-selected', 'false');
      b.dataset.go = String(i);
      b.innerHTML = '<span class="dock__tip">' + (s.dataset.title || '') + '</span>';
      b.addEventListener('click', function () { go(i); });
      rail.appendChild(b);
      ticks.push(b);
    });
  }

  /* ---------- 目录 ---------- */
  var toc = $('#toc');
  var tocGrid = $('#tocGrid');
  var tocBtn = $('#tocBtn');
  var tocItems = [];

  if (tocGrid) {
    var groups = [];
    slides.forEach(function (s, i) {
      var sec = s.dataset.sec || '';
      var last = groups[groups.length - 1];
      if (!last || last.sec !== sec) {
        last = { sec: sec, items: [] };
        groups.push(last);
      }
      last.items.push({ i: i, title: s.dataset.title || '' });
    });

    groups.forEach(function (g) {
      var h = document.createElement('p');
      h.className = 'toc__group';
      h.textContent = g.sec;
      tocGrid.appendChild(h);

      g.items.forEach(function (it) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'toc__item';
        b.dataset.go = String(it.i);
        b.innerHTML = '<b class="mono">' + pad(it.i + 1) + '</b><span>' + it.title +
                      '</span><i class="mono">→</i>';
        b.addEventListener('click', function () {
          go(it.i);
          closeToc();
        });
        tocGrid.appendChild(b);
        tocItems.push(b);
      });
    });
  }

  function openToc() {
    if (!toc) return;
    toc.hidden = false;
    requestAnimationFrame(function () {
      toc.classList.add('is-open');
      if (tocBtn) tocBtn.setAttribute('aria-expanded', 'true');
      var first = $('.toc__close', toc);
      if (first) first.focus();
    });
  }

  function closeToc() {
    if (!toc || toc.hidden) return;
    toc.classList.remove('is-open');
    if (tocBtn) {
      tocBtn.setAttribute('aria-expanded', 'false');
      tocBtn.focus();
    }
    window.setTimeout(function () {
      if (!toc.classList.contains('is-open')) toc.hidden = true;
    }, reduced ? 0 : 420);
  }

  if (tocBtn) tocBtn.addEventListener('click', function () {
    if (toc && toc.classList.contains('is-open')) closeToc(); else openToc();
  });
  $$('[data-toc-close]').forEach(function (el) {
    el.addEventListener('click', closeToc);
  });

  /* ---------- 统一 data-go 跳转 ---------- */
  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-go]');
    if (!target) return;
    var n = parseInt(target.dataset.go, 10);
    if (isNaN(n)) return;
    e.preventDefault();
    go(n);
    closeToc();
  });

  /* ---------- 点击舞台翻页 ---------- */
  if (stage) {
    stage.addEventListener('click', function (e) {
      if (!finePointer) return;
      if (e.target.closest('a,button,video,input,textarea,select,label,[role="slider"]')) return;
      if (String(window.getSelection() || '').length > 0) return;
      var cardBody = e.target.closest('.card__body');
      if (cardBody && cardBody.scrollHeight > cardBody.clientHeight + 6) {
        // 内容还能往下读时，点击卡片下缘三分之一才翻页
        var r = cardBody.getBoundingClientRect();
        if (e.clientY < r.bottom - 56) return;
      }
      go(cur + 1);
    });

    stage.addEventListener('wheel', function (e) {
      var active = slides[cur];
      var body = active && active.querySelector('.card__body');
      if (body && body.scrollHeight > body.clientHeight + 4) {
        var atTop = body.scrollTop <= 1;
        var atBottom = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
        if (e.deltaY > 0 && !atBottom) return;
        if (e.deltaY < 0 && !atTop) return;
      }
      if (Math.abs(e.deltaY) < 6) return;
      e.preventDefault();
      var now = Date.now();
      if (now - wheelLock < 720) return;
      wheelLock = now;
      go(cur + (e.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    /* 触摸滑动：内容滚到边界后才翻页 */
    var ty = 0, tx = 0, tracking = false, tBody = null;
    stage.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      tracking = true;
      ty = e.touches[0].clientY;
      tx = e.touches[0].clientX;
      tBody = e.target.closest('.card__body');
    }, { passive: true });

    stage.addEventListener('touchend', function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches[0];
      var dy = t.clientY - ty;
      var dx = t.clientX - tx;
      var b = tBody;
      tBody = null;
      if (Math.abs(dy) < 60 || Math.abs(dy) < Math.abs(dx)) return;
      if (b && b.scrollHeight > b.clientHeight + 4) {
        var atTop = b.scrollTop <= 1;
        var atBottom = b.scrollTop + b.clientHeight >= b.scrollHeight - 2;
        if (dy < 0 && !atBottom) return;
        if (dy > 0 && !atTop) return;
      }
      go(cur + (dy < 0 ? 1 : -1));
    }, { passive: true });
  }

  /* ---------- 键盘 ---------- */
  document.addEventListener('keydown', function (e) {
    var t = e.target;
    var tag = (t.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) return;
    if (t.id === 'vidTrack') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    switch (e.key) {
      case 'Escape':
        closeToc();
        break;
      case 'ArrowRight':
      case 'ArrowDown':
      case 'PageDown':
        e.preventDefault(); go(cur + 1); break;
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'PageUp':
        e.preventDefault(); go(cur - 1); break;
      case 'Home':
        e.preventDefault(); go(0); break;
      case 'End':
        e.preventDefault(); go(total - 1); break;
      case ' ':
      case 'Spacebar':
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        go(cur + (e.shiftKey ? -1 : 1));
        break;
    }
  });

  /* ---------- 回首页按钮 ---------- */
  $$('[data-go="0"]').forEach(function (b) {
    if (b.tagName === 'BUTTON' && !b.hasAttribute('aria-label')) b.setAttribute('aria-label', '回到封面');
  });

  /* ---------- 实机录像 ---------- */
  var vid = $('#vid');
  var videoSlide = slides.findIndex(function (s) { return !!s.querySelector('#vidFrame'); });
  var wrap = vid ? $('.vid') : null;

  if (vid && wrap) {
    var playBtn = $('#vidPlay');
    var toggleBtn = $('#vidToggle');
    var track = $('#vidTrack');
    var fill = $('#vidFill');
    var timeEl = $('#vidTime');
    var muteBtn = $('#vidMute');
    var duration = 190;

    var fmt = function (t) {
      if (!isFinite(t) || t < 0) t = 0;
      var m = Math.floor(t / 60), s = Math.floor(t % 60);
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    };

    var paintVid = function () {
      var d = vid.duration && isFinite(vid.duration) ? vid.duration : duration;
      var p = d ? Math.min(1, vid.currentTime / d) : 0;
      if (fill) fill.style.width = (p * 100).toFixed(2) + '%';
      if (timeEl) timeEl.textContent = fmt(vid.currentTime) + ' / ' + fmt(d);
      if (track) track.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    };

    var setPlaying = function (on) {
      wrap.classList.toggle('is-playing', on);
      if (toggleBtn) toggleBtn.setAttribute('aria-label', on ? '暂停' : '播放实机录像');
    };

    var play = function () {
      var r = vid.play();
      if (r && r.catch) r.catch(function () {});
    };

    if (playBtn) playBtn.addEventListener('click', function (e) { e.stopPropagation(); play(); });
    if (toggleBtn) toggleBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (vid.paused) play(); else vid.pause();
    });

    $('#vidFrame').addEventListener('click', function (e) {
      e.stopPropagation();
      if (vid.paused) play(); else vid.pause();
    });

    vid.addEventListener('play', function () { setPlaying(true); });
    vid.addEventListener('pause', function () { setPlaying(false); });
    vid.addEventListener('timeupdate', paintVid);
    vid.addEventListener('loadedmetadata', function () {
      if (vid.duration && isFinite(vid.duration)) duration = vid.duration;
      paintVid();
    });
    vid.addEventListener('durationchange', paintVid);

    if (track) {
      var seeking = false;
      var seekTo = function (clientX) {
        var r = track.getBoundingClientRect();
        var p = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
        var d = vid.duration && isFinite(vid.duration) ? vid.duration : duration;
        vid.currentTime = p * d;
        paintVid();
      };
      track.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
        seeking = true;
        track.setPointerCapture && track.setPointerCapture(e.pointerId);
        seekTo(e.clientX);
      });
      track.addEventListener('pointermove', function (e) { if (seeking) seekTo(e.clientX); });
      track.addEventListener('pointerup', function () { seeking = false; });
      track.addEventListener('pointercancel', function () { seeking = false; });
      track.addEventListener('keydown', function (e) {
        var d = vid.duration && isFinite(vid.duration) ? vid.duration : duration;
        if (e.key === 'ArrowRight') { vid.currentTime = Math.min(d, vid.currentTime + 5); paintVid(); e.preventDefault(); }
        if (e.key === 'ArrowLeft') { vid.currentTime = Math.max(0, vid.currentTime - 5); paintVid(); e.preventDefault(); }
      });
    }

    if (muteBtn) muteBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      vid.muted = !vid.muted;
      wrap.classList.toggle('is-unmuted', !vid.muted);
      muteBtn.setAttribute('aria-label', vid.muted ? '打开声音' : '关闭声音');
    });

    paintVid();
  }

  /* ---------- 启动 ---------- */
  paint();
  if (stage) stage.dataset.dir = 'fwd';

  window.addEventListener('load', checkOverflow);
  $$('img').forEach(function (img) {
    if (!img.complete) img.addEventListener('load', checkOverflow);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(checkOverflow);

  window.addEventListener('hashchange', function () {
    var n = fromHash();
    if (n !== cur) go(n, true);
  });

  // 视口变化时复位内部滚动位置
  var rt;
  window.addEventListener('resize', function () {
    window.clearTimeout(rt);
    rt = window.setTimeout(function () {
      $$('.card__body').forEach(function (b) { b.scrollTop = 0; });
      paint();
    }, 220);
  });
})();
