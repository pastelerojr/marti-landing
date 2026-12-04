/* =========================================================================
   MARTI MANDUCI — Interacciones
   Sin dependencias externas: si algo falla, el contenido sigue visible.
   ========================================================================= */
(() => {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = navigator.connection && navigator.connection.saveData;

  /* ---------------------------------------------------------------
     Un solo audio a la vez: video del show, covers, YouTube y Spotify.
     Cada fuente se registra con su forma de pausarse; cuando una empieza
     a sonar, "reclama" el audio y todas las demás se pausan.
     --------------------------------------------------------------- */
  const media = {
    sources: new Set(),
    register(source) { this.sources.add(source); return source; },
    claim(owner) {
      this.sources.forEach((s) => { if (s !== owner) s.pause(); });
    },
  };
  const videoSources = new WeakMap();

  // Cualquier <video> que empiece a sonar (o al que le activen el sonido) reclama el audio
  const claimVideo = (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement) || v.muted || v.paused) return;
    const source = videoSources.get(v);
    if (source) media.claim(source);
  };
  document.addEventListener('play', claimVideo, true);
  document.addEventListener('volumechange', claimVideo, true);

  /* ---------------------------------------------------------------
     Encabezado: fondo al hacer scroll + sección actual en el menú
     --------------------------------------------------------------- */
  const header = $('#site-header');
  const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const navLinks = $$('.main-nav a');
  const sections = navLinks.map((a) => $(a.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window) {
    const navObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => {
          const isCurrent = a.getAttribute('href') === '#' + entry.target.id;
          a.classList.toggle('is-current', isCurrent);
          if (isCurrent) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => navObserver.observe(s));
  }

  /* ---------------------------------------------------------------
     Menú móvil accesible (Esc para cerrar, foco contenido)
     --------------------------------------------------------------- */
  const toggle = $('#menu-toggle');
  const menu = $('#mobile-menu');
  const toggleLabel = $('.menu-toggle-label', toggle);

  const openMenu = () => {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add('is-open'));
    toggle.setAttribute('aria-expanded', 'true');
    toggleLabel.textContent = 'Cerrar';
    document.body.classList.add('menu-open');
    $('main').inert = true;
    $('#site-footer').inert = true;
    const first = $('a', menu);
    if (first) first.focus();
  };
  const closeMenu = (returnFocus = true) => {
    menu.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggleLabel.textContent = 'Menú';
    document.body.classList.remove('menu-open');
    $('main').inert = false;
    $('#site-footer').inert = false;
    setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, 350);
    if (returnFocus) toggle.focus();
  };

  toggle.addEventListener('click', () => {
    toggle.getAttribute('aria-expanded') === 'true' ? closeMenu() : openMenu();
  });
  $$('a', menu).forEach((a) => {
    // Los links externos se abren en otra pestaña: el menú puede quedar abierto
    if (a.target !== '_blank') a.addEventListener('click', () => closeMenu(false));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') closeMenu();
  });
  window.matchMedia('(min-width: 960px)').addEventListener('change', (e) => {
    if (e.matches && toggle.getAttribute('aria-expanded') === 'true') closeMenu(false);
  });

  /* ---------------------------------------------------------------
     Aparición suave al hacer scroll
     --------------------------------------------------------------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver((entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach((el) => revealObserver.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('is-visible'));
  }

  /* ---------------------------------------------------------------
     Mi show: video de presentación
     Arranca en silencio cuando entra en pantalla (como antes) y se pausa
     al salir. El botón "Activar sonido" lo convierte en el medio activo.
     --------------------------------------------------------------- */
  const showVideo = $('#show-video');
  const soundBtn = $('#sound-toggle');
  const playBtn = $('#play-toggle');
  let userPaused = false;

  function syncSound() {
    if (!showVideo) return;
    const on = !showVideo.muted;
    soundBtn.setAttribute('aria-pressed', String(on));
    $('.sound-toggle-label', soundBtn).textContent = on ? 'Silenciar' : 'Activar sonido';
  }
  function syncPlay() {
    const paused = showVideo.paused;
    playBtn.classList.toggle('is-paused', paused);
    playBtn.setAttribute('aria-label', paused ? 'Reproducir video' : 'Pausar video');
  }

  if (showVideo) {
    videoSources.set(showVideo, media.register({
      pause() {
        // Si empieza a sonar otra cosa, la presentación se pausa y vuelve a quedar en silencio
        if (!showVideo.paused) showVideo.pause();
        if (!showVideo.muted) { showVideo.muted = true; syncSound(); }
      },
    }));
    const autoplayAllowed = !reduceMotion && !saveData;
    showVideo.volume = 0.8;
    showVideo.addEventListener('play', syncPlay);
    showVideo.addEventListener('pause', syncPlay);
    syncPlay();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          if (autoplayAllowed && !userPaused) showVideo.play().catch(() => {});
        } else if (!showVideo.paused) {
          showVideo.pause();
        }
      }, { threshold: 0.35 }).observe(showVideo);
    }

    let heardFromStart = false;
    soundBtn.addEventListener('click', () => {
      showVideo.muted = !showVideo.muted;
      if (!showVideo.muted) {
        // La primera vez que activan el sonido, la presentación arranca desde el principio
        if (!heardFromStart) { showVideo.currentTime = 0; heardFromStart = true; }
        userPaused = false;
        if (showVideo.paused) showVideo.play().catch(() => {});
      }
      syncSound();
    });
    playBtn.addEventListener('click', () => {
      if (showVideo.paused) {
        userPaused = false;
        showVideo.play().catch(() => {});
      } else {
        userPaused = true;
        showVideo.pause();
      }
    });
  }

  /* ---------------------------------------------------------------
     Covers: el video se carga recién cuando la persona toca "play"
     --------------------------------------------------------------- */
  const coversList = $('#covers-list');
  const coverVideos = [];
  // Marca si hay algún cover sonando (el botón flotante se oculta en celular para no tapar controles)
  const syncCoverPlaying = () => {
    document.body.classList.toggle('cover-playing', coverVideos.some((v) => !v.paused && !v.ended));
  };
  $$('.cover-card').forEach((card) => {
    const btn = $('.cover-play', card);
    btn.addEventListener('click', () => {
      let video = $('video', card);
      if (!video) {
        video = document.createElement('video');
        video.src = card.dataset.src;
        video.controls = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.poster = $('img', card).src;
        video.setAttribute('aria-label', btn.getAttribute('aria-label').replace('Reproducir ', ''));
        videoSources.set(video, media.register({ pause: () => video.pause() }));
        ['play', 'pause', 'ended'].forEach((ev) => video.addEventListener(ev, syncCoverPlaying));
        coverVideos.push(video);
        card.appendChild(video);
      }
      card.classList.add('is-active');
      video.play().catch(() => {});
      video.focus({ preventScroll: true });
      card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' });
    });
  });

  // Flechas en escritorio
  const scrollerBtns = $$('.scroller-btn');
  const updateScroller = () => {
    if (!coversList) return;
    const max = coversList.scrollWidth - coversList.clientWidth - 2;
    $('#covers').classList.toggle('fits', max <= 0);
    scrollerBtns.forEach((b) => {
      b.disabled = b.dataset.dir === '-1' ? coversList.scrollLeft <= 2 : coversList.scrollLeft >= max;
    });
  };
  scrollerBtns.forEach((b) => b.addEventListener('click', () => {
    const card = $('.cover-card', coversList);
    const step = card ? card.getBoundingClientRect().width + 14 : 300;
    coversList.scrollBy({ left: step * Number(b.dataset.dir), behavior: reduceMotion ? 'auto' : 'smooth' });
  }));
  if (coversList) {
    coversList.addEventListener('scroll', updateScroller, { passive: true });
    window.addEventListener('resize', updateScroller);
    updateScroller();
  }

  /* ---------------------------------------------------------------
     Música: YouTube
     El reproductor se carga recién al tocar play. Se usa la API oficial
     de YouTube para saber cuándo suena y poder pausarlo.
     --------------------------------------------------------------- */
  const loadScript = (src) => new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });

  const facade = $('#yt-facade');
  const ytPlay = $('#yt-play');
  const ytThumb = $('#yt-thumb');
  const tracks = $$('.track');
  let ytApi = null;
  let ytPlayer = null;     // reproductor de la API
  let ytFallback = null;   // iframe simple si la API no carga

  const loadYouTubeApi = () => ytApi || (ytApi = new Promise((resolve, reject) => {
    if (window.YT && window.YT.Player) { resolve(window.YT); return; }
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };
    loadScript('https://www.youtube.com/iframe_api').catch(reject);
    setTimeout(() => reject(new Error('YouTube API timeout')), 8000);
  }));

  const ytSource = media.register({
    pause() {
      if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo();
      else if (ytFallback) { ytFallback.remove(); ytFallback = null; showFacade(true); }
    },
  });

  function showFacade(visible) {
    facade.classList.toggle('is-playing', !visible);
    ytThumb.hidden = !visible;
    ytPlay.hidden = !visible;
  }

  const ytTitle = () => `Marti Manduci – ${$('#yt-title').textContent} (YouTube)`;

  const playYouTube = async () => {
    const id = facade.dataset.video;
    media.claim(ytSource); // lo que estuviera sonando se pausa en el momento del toque
    showFacade(false);

    if (ytPlayer) {
      ytPlayer.loadVideoById(id);
      ytPlayer.getIframe().title = ytTitle();
      return;
    }
    try {
      const YT = await loadYouTubeApi();
      if (ytPlayer) { ytPlayer.loadVideoById(facade.dataset.video); return; }
      const mount = document.createElement('div');
      facade.appendChild(mount);
      ytPlayer = new YT.Player(mount, {
        host: 'https://www.youtube-nocookie.com',
        videoId: facade.dataset.video,
        playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: (e) => {
            e.target.getIframe().title = ytTitle();
            e.target.playVideo();
          },
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.PLAYING) media.claim(ytSource);
          },
        },
      });
    } catch (err) {
      // Plan B: iframe común (se reemplaza o se quita al sonar otra cosa)
      if (ytFallback) ytFallback.remove();
      ytFallback = document.createElement('iframe');
      ytFallback.src = `https://www.youtube-nocookie.com/embed/${facade.dataset.video}?autoplay=1&rel=0&playsinline=1`;
      ytFallback.title = ytTitle();
      ytFallback.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      ytFallback.allowFullscreen = true;
      facade.appendChild(ytFallback);
    }
  };

  if (facade) {
    ytPlay.addEventListener('click', playYouTube);
    // Elegir una canción de la lista la reproduce
    tracks.forEach((t) => t.addEventListener('click', () => {
      tracks.forEach((o) => {
        o.classList.toggle('is-active', o === t);
        o.setAttribute('aria-pressed', String(o === t));
      });
      facade.dataset.video = t.dataset.video;
      ytThumb.src = `https://i.ytimg.com/vi/${t.dataset.video}/hqdefault.jpg`;
      $('#yt-title').textContent = t.dataset.title;
      $('#yt-kind').textContent = t.dataset.kind;
      ytPlay.setAttribute('aria-label', `Reproducir “${t.dataset.title}” (${t.dataset.kind.toLowerCase()}) en YouTube`);
      playYouTube();
    }));
  }

  /* ---------------------------------------------------------------
     Música: Spotify
     Se carga con la API oficial de Spotify cuando la sección se acerca,
     para poder pausarlo si suena otra cosa (y viceversa).
     --------------------------------------------------------------- */
  const spotifyMount = $('#spotify-embed');
  if (spotifyMount) {
    const uri = spotifyMount.dataset.uri;
    let controller = null;
    let spotifyPaused = true;
    let done = false;

    const spotifySource = media.register({
      pause() { if (controller && !spotifyPaused) controller.pause(); },
    });

    const plainIframe = () => {
      if (done) return;
      done = true;
      const iframe = document.createElement('iframe');
      iframe.src = `https://open.spotify.com/embed/${uri.split(':').slice(1).join('/')}?utm_source=generator&theme=0`;
      iframe.title = 'Marti Manduci en Spotify';
      iframe.height = '352';
      iframe.width = '100%';
      iframe.loading = 'lazy';
      iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      spotifyMount.replaceWith(iframe);
    };

    const startSpotify = () => {
      window.onSpotifyIframeApiReady = (IFrameAPI) => {
        if (done) return;
        done = true;
        IFrameAPI.createController(spotifyMount, { uri, width: '100%', height: 352 }, (ctrl) => {
          controller = ctrl;
          ctrl.addListener('ready', () => {
            const iframe = $('.music-spotify iframe');
            if (iframe) iframe.title = 'Marti Manduci en Spotify';
          });
          ctrl.addListener('playback_update', (e) => {
            const paused = !e.data || e.data.isPaused;
            if (spotifyPaused && !paused) media.claim(spotifySource); // empezó a sonar
            spotifyPaused = paused;
          });
        });
      };
      loadScript('https://open.spotify.com/embed/iframe-api/v1').catch(plainIframe);
      setTimeout(plainIframe, 8000); // si la API no responde, se muestra el reproductor común
    };

    if ('IntersectionObserver' in window) {
      const spotifyObserver = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) { spotifyObserver.disconnect(); startSpotify(); }
      }, { rootMargin: '600px 0px' });
      spotifyObserver.observe(spotifyMount);
    } else {
      startSpotify();
    }
  }

  /* ---------------------------------------------------------------
     Mi show: el botón "Consultar" de cada formato lleva al contacto y
     deja el formato escrito en el mensaje (si todavía está vacío).
     --------------------------------------------------------------- */
  $$('.format-cta').forEach((link) => link.addEventListener('click', () => {
    const message = $('#message');
    if (message && !message.value.trim()) {
      message.value = `Hola Marti, me interesa el formato ${link.dataset.format}. `;
    }
  }));

  /* ---------------------------------------------------------------
     Formulario de contacto (FormSubmit vía AJAX)
     Sin JS, el formulario se envía igual de la forma tradicional.
     --------------------------------------------------------------- */
  const form = $('#contact-form');
  const status = $('#form-status');
  const IG_FALLBACK = 'Si preferís, escribile por <a href="https://www.instagram.com/martimanduci" target="_blank" rel="noopener noreferrer">Instagram</a>.';

  const setStatus = (type, html) => {
    status.className = 'form-status' + (type ? ' is-' + type : '');
    status.innerHTML = html;
  };
  const fieldError = (input, msg) => {
    const field = input.closest('.field');
    let err = $('.field-error', field);
    if (msg) {
      field.classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      if (!err) {
        err = document.createElement('p');
        err.className = 'field-error';
        err.id = input.id + '-error';
        field.appendChild(err);
      }
      err.textContent = msg;
      input.setAttribute('aria-describedby', err.id);
    } else {
      field.classList.remove('has-error');
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      if (err) err.remove();
    }
  };
  const validate = () => {
    let firstInvalid = null;
    $$('input[required], textarea[required]', form).forEach((input) => {
      let msg = '';
      if (!input.value.trim()) msg = 'Este campo es obligatorio.';
      else if (input.type === 'email' && !input.validity.valid) msg = 'Revisá el email: parece incompleto.';
      fieldError(input, msg);
      if (msg && !firstInvalid) firstInvalid = input;
    });
    return firstInvalid;
  };

  if (form) {
    $$('input, textarea', form).forEach((input) => {
      input.addEventListener('input', () => { if (input.closest('.has-error')) fieldError(input, ''); });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const invalid = validate();
      if (invalid) {
        setStatus('error', 'Faltan algunos datos para poder enviar la consulta.');
        invalid.focus();
        return;
      }

      const btn = $('button[type="submit"]', form);
      const label = $('.btn-label', btn);
      btn.disabled = true;
      label.textContent = 'Enviando…';
      setStatus('', '');
      // FormSubmit a veces tarda: avisamos que sigue en curso para que nadie piense que se colgó
      const slowTimer = setTimeout(() => {
        setStatus('', 'Está tardando un poco más de lo normal, pero se sigue enviando. No cierres la página.');
      }, 8000);

      try {
        const res = await fetch(form.dataset.ajaxAction, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' },
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && String(data.success) === 'true') {
          setStatus('success', '¡Gracias! Tu consulta fue enviada. Te contactaremos por email para seguir conversando.');
          form.reset();
        } else {
          throw new Error(data.message || 'Respuesta inesperada');
        }
      } catch (err) {
        setStatus('error', 'No pudimos enviar el mensaje. Probá de nuevo en unos minutos. ' + IG_FALLBACK);
      } finally {
        clearTimeout(slowTimer);
        btn.disabled = false;
        label.textContent = 'Enviar consulta';
      }
    });
  }

  /* ---------------------------------------------------------------
     Acceso flotante "Escribile a Marti"
     - Aparece después de la portada.
     - Se oculta mientras el formulario o el pie están a la vista, y
       mientras suena un cover (para no tapar los controles en celular).
     - Se destaca al llegar a "Historia de Marti".
     --------------------------------------------------------------- */
  const floatCta = $('#float-cta');
  if (floatCta && 'IntersectionObserver' in window) {
    const state = { hero: true, contact: false, footer: false };
    const render = () => {
      const covering = document.body.classList.contains('cover-playing') && window.innerWidth < 960;
      const show = !state.hero && !state.contact && !state.footer && !covering;
      floatCta.classList.toggle('is-visible', show);
      floatCta.tabIndex = show ? 0 : -1;
    };
    const watch = (el, key, options) => {
      if (!el) return;
      new IntersectionObserver(([entry]) => { state[key] = entry.isIntersecting; render(); }, options).observe(el);
    };
    watch($('#inicio'), 'hero', { threshold: 0, rootMargin: '0px 0px -40% 0px' });
    watch($('#contacto'), 'contact', { threshold: 0, rootMargin: '-15% 0px -15% 0px' });
    watch($('#site-footer'), 'footer', { threshold: 0 });

    // En "Historia" el círculo late y muestra su texto unos segundos;
    // después vuelve a ser solo el círculo para no tapar contenido.
    const story = $('#historia');
    let labelTimer;
    if (story) {
      new IntersectionObserver(([entry]) => {
        floatCta.classList.toggle('is-featured', entry.isIntersecting);
        clearTimeout(labelTimer);
        if (entry.isIntersecting) {
          floatCta.classList.add('show-label');
          labelTimer = setTimeout(() => floatCta.classList.remove('show-label'), 4000);
        } else {
          floatCta.classList.remove('show-label');
        }
      }, { rootMargin: '-35% 0px -35% 0px' }).observe(story);
    }

    new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* Año del pie */
  const year = $('#year');
  if (year) year.textContent = new Date().getFullYear();
})();
