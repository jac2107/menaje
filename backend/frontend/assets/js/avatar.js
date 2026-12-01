/**
 * avatar.js
 * Avatar del asistente de Menaje ("Mena"). Solo presentacion, sin backend.
 * Es un asistente virtual en SVG con audifono: parpadea, respira, mira hacia arriba
 * y levanta las cejas mientras el chat piensa, y mueve boca y cabeza al responder.
 * Si la voz esta activada, lee la respuesta con una voz en espanol del navegador
 * (speechSynthesis) y la boca sigue el audio.
 *
 * Se usa en dos sitios:
 *   - Widget flotante del chat (se engancha solo si existe #chat-container).
 *   - Modulo "Mena IA" (pagina completa): window.MenajeAvatar.montar(contenedor, {grande:true}).
 * No llama a ninguna API ni agrega requisitos.
 */
(function () {
    'use strict';

    const CSS = `
    .menaje-avatar{display:flex;align-items:center;gap:12px;padding:8px 14px;border-bottom:1px solid rgba(255,255,255,.08);background:linear-gradient(180deg,rgba(138,164,255,.10),rgba(138,164,255,0))}
    .menaje-avatar svg{width:72px;height:72px;flex:none;border-radius:50%;box-shadow:0 0 0 3px rgba(138,164,255,.55),0 6px 16px rgba(0,0,0,.35);transition:box-shadow .3s}
    .menaje-avatar.av-grande{padding:16px 22px;gap:18px}
    .menaje-avatar.av-grande svg{width:120px;height:120px}
    .menaje-avatar .av-info{flex:1;min-width:0}
    .menaje-avatar .av-nombre{font-weight:700;font-size:13px}
    .menaje-avatar.av-grande .av-nombre{font-size:18px}
    .menaje-avatar .av-estado{font-size:12px;opacity:.85;margin-top:2px;line-height:1.35}
    .menaje-avatar.av-grande .av-estado{font-size:14px}
    .menaje-avatar .av-voz{background:none;border:1px solid rgba(255,255,255,.25);border-radius:10px;color:inherit;cursor:pointer;padding:6px 10px;font-size:16px;flex:none}
    .menaje-avatar .av-voz[aria-pressed="true"]{background:rgba(138,164,255,.30);border-color:#8aa4ff}
    .menaje-avatar .av-tronco{animation:av-respira 4s ease-in-out infinite;transform-origin:60px 120px}
    .menaje-avatar .av-parpado{transform-box:fill-box;transform-origin:center;animation:av-parpadeo 4.5s infinite}
    .menaje-avatar .av-cabeza{transform-origin:60px 92px;transition:transform .4s}
    .menaje-avatar .av-ceja{transition:transform .3s}
    .menaje-avatar .av-iris{transition:transform .3s}
    .menaje-avatar[data-estado="pensando"] svg{animation:av-aro-oro 1.4s ease-in-out infinite}
    .menaje-avatar[data-estado="hablando"] svg{animation:av-aro-teal .9s ease-in-out infinite}
    .menaje-avatar[data-estado="pensando"] .av-cabeza{transform:rotate(-5deg)}
    .menaje-avatar[data-estado="pensando"] .av-ceja{transform:translateY(-3px)}
    .menaje-avatar[data-estado="pensando"] .av-iris{transform:translate(2px,-2.5px)}
    .menaje-avatar[data-estado="hablando"] .av-cabeza{animation:av-asiente .7s ease-in-out infinite}
    .menaje-avatar[data-estado="hablando"] .av-ceja{transform:translateY(-1px)}
    .menaje-avatar .av-puntos{display:none}
    .menaje-avatar[data-estado="pensando"] .av-puntos{display:inline}
    @keyframes av-parpadeo{0%,93%,100%{transform:scaleY(1)}96.5%{transform:scaleY(.08)}}
    @keyframes av-respira{0%,100%{transform:scale(1)}50%{transform:scale(1.015) translateY(-.6px)}}
    @keyframes av-asiente{0%,100%{transform:rotate(0) translateY(0)}50%{transform:rotate(1.6deg) translateY(1px)}}
    @keyframes av-aro-oro{0%,100%{box-shadow:0 0 0 3px rgba(217,178,94,.6),0 0 0 3px rgba(217,178,94,0)}50%{box-shadow:0 0 0 3px rgba(217,178,94,.9),0 0 0 11px rgba(217,178,94,.12)}}
    @keyframes av-aro-teal{0%,100%{box-shadow:0 0 0 3px rgba(54,173,163,.7),0 0 0 3px rgba(54,173,163,0)}50%{box-shadow:0 0 0 3px rgba(54,173,163,1),0 0 0 11px rgba(54,173,163,.14)}}
    @media (max-width:520px){.menaje-avatar.av-grande svg{width:88px;height:88px}}
    @media (prefers-reduced-motion:reduce){.menaje-avatar *,.menaje-avatar svg{animation:none!important}}`;

    const SVG = `
    <svg viewBox="0 0 120 120" role="img" aria-label="Mena, asistente virtual de Menaje">
      <defs>
        <linearGradient id="av-fondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34508f"/><stop offset="1" stop-color="#0f1647"/></linearGradient>
        <linearGradient id="av-piel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1c6a4"/><stop offset="1" stop-color="#e0aa80"/></linearGradient>
        <linearGradient id="av-pelo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#47342e"/><stop offset="1" stop-color="#1d1415"/></linearGradient>
        <linearGradient id="av-camisa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3cb9ae"/><stop offset="1" stop-color="#23867e"/></linearGradient>
        <clipPath id="av-clip"><circle cx="60" cy="60" r="60"/></clipPath>
      </defs>
      <g clip-path="url(#av-clip)">
        <rect width="120" height="120" fill="url(#av-fondo)"/>
        <circle cx="96" cy="24" r="24" fill="#8aa4ff" opacity=".13"/>
        <circle cx="16" cy="100" r="18" fill="#36ada3" opacity=".12"/>
        <g class="av-tronco">
          <path d="M0 124 C2 100 24 92 46 90 L74 90 C96 92 118 100 120 124 Z" fill="url(#av-camisa)"/>
          <path d="M49 72 L49 93 Q60 101 71 93 L71 72 Z" fill="#d49b74"/>
          <path d="M45 89 L54 86.5 L60 100 L49 101 Z" fill="#effcfa"/>
          <path d="M75 89 L66 86.5 L60 100 L71 101 Z" fill="#dff5f2"/>
          <path d="M60 100 L60 124" stroke="#1b6a63" stroke-width="1.6"/>
          <circle cx="60" cy="108" r="1.3" fill="#1b6a63"/><circle cx="60" cy="115" r="1.3" fill="#1b6a63"/>
          <circle cx="90" cy="108" r="3.4" fill="#d9b25e"/><circle cx="90" cy="108" r="1.5" fill="#fff3cf"/>
        </g>
        <g class="av-cabeza">
          <ellipse cx="30" cy="62" rx="4.6" ry="8" fill="#dca67e"/>
          <ellipse cx="90" cy="62" rx="4.6" ry="8" fill="#dca67e"/>
          <path d="M31 54 C31 36 44 27 60 27 C76 27 89 36 89 54 L89 64 C89 82 76 93 60 93 C44 93 31 82 31 64 Z" fill="url(#av-piel)"/>
          <path d="M33 66 C34 84 46 92 60 92 C74 92 86 84 87 66 C84 80 74 86 60 86 C46 86 36 80 33 66 Z" fill="#3a2a26" opacity=".15"/>
          <path d="M31 52 L34.6 50 L34.6 62 L31 67 Z" fill="url(#av-pelo)"/>
          <path d="M89 52 L85.4 50 L85.4 62 L89 67 Z" fill="url(#av-pelo)"/>
          <path d="M29 58 C24 32 40 14 62 14 C84 14 98 32 91 58 C90 50 87 43 81 39 C73 43 58 40 46 35 C38 40 33 47 29 58 Z" fill="url(#av-pelo)"/>
          <path d="M41 27 C45 11 74 7 86 24 C74 18 56 18 41 27 Z" fill="#5a443c"/>
          <ellipse cx="41" cy="67" rx="6" ry="3.2" fill="#ff8f8f" opacity=".22"/>
          <ellipse cx="79" cy="67" rx="6" ry="3.2" fill="#ff8f8f" opacity=".22"/>
          <g class="av-ceja"><path d="M37 47.5 Q46 42 55 46.5" stroke="#2a1d1d" stroke-width="3.3" fill="none" stroke-linecap="round"/></g>
          <g class="av-ceja"><path d="M65 46.5 Q74 42 83 47.5" stroke="#2a1d1d" stroke-width="3.3" fill="none" stroke-linecap="round"/></g>
          <g class="av-parpado"><ellipse cx="46" cy="56" rx="6.3" ry="5.4" fill="#fff"/><g class="av-iris"><circle cx="46" cy="56.4" r="3.6" fill="#4a3226"/><circle cx="46" cy="56.4" r="1.7" fill="#1b1210"/><circle cx="47.3" cy="55" r="1.1" fill="#fff"/></g></g>
          <g class="av-parpado"><ellipse cx="74" cy="56" rx="6.3" ry="5.4" fill="#fff"/><g class="av-iris"><circle cx="74" cy="56.4" r="3.6" fill="#4a3226"/><circle cx="74" cy="56.4" r="1.7" fill="#1b1210"/><circle cx="75.3" cy="55" r="1.1" fill="#fff"/></g></g>
          <path d="M60 57 C58.2 63 57.6 67 60 68.6 C61.5 69.2 63 68.6 63.6 67.4" stroke="#c18a64" stroke-width="1.8" fill="none" stroke-linecap="round"/>
          <path class="av-boca" d="" fill="#7a2a36" stroke="#7a2a36" stroke-width="2.2" stroke-linejoin="round"/>
          <path class="av-dientes" d="" fill="#fff"/>
          <path d="M27 58 C24 36 40 21 60 21 C80 21 96 36 93 58" stroke="#cfd8ff" stroke-width="3.4" fill="none" stroke-linecap="round"/>
          <rect x="21" y="51" width="9" height="17" rx="4.5" fill="#8aa4ff"/>
          <rect x="90" y="51" width="9" height="17" rx="4.5" fill="#8aa4ff"/>
          <path d="M26 67 C27 81 38 86 51 85" stroke="#cfd8ff" stroke-width="2.4" fill="none" stroke-linecap="round"/>
          <circle cx="53" cy="85" r="3.5" fill="#ffb347"/>
        </g>
      </g>
    </svg>`;

    const TEXTO = {
        reposo: 'Hola, soy Mena. Pregúntame por tu evento.',
        pensando: 'Pensando',
        hablando: 'Te respondo…'
    };

    // Formas de la boca: [semiancho, curva inferior, curva superior]. La 0 es la sonrisa cerrada.
    const FORMAS = [[9, 81, 77.5], [8.5, 84, 76.5], [9, 89, 76], [9.5, 93, 75.5], [6.5, 89, 72]];
    function formaBoca(i) {
        const [w, bot, top] = FORMAS[i];
        const boca = `M${60 - w} 75 Q60 ${bot} ${60 + w} 75 Q60 ${top} ${60 - w} 75 Z`;
        let dientes = '';
        if (i > 0 && i < FORMAS.length - 1) {
            const t = Math.min(2.8, (bot - top) * 0.3);
            dientes = `M${60 - w + 1.4} 75.2 Q60 ${top + 0.4} ${60 + w - 1.4} 75.2 Q60 ${top + 0.4 + 2 * t} ${60 - w + 1.4} 75.2 Z`;
        }
        return { boca, dientes };
    }

    let cssPuesto = false;
    function ponerCSS() {
        if (cssPuesto) return;
        const style = document.createElement('style');
        style.textContent = CSS;
        document.head.appendChild(style);
        cssPuesto = true;
    }

    /** Texto limpio para leer: sin emojis, enlaces ni marcas de Markdown. */
    function limpiar(t) {
        return String(t)
            .replace(/https?:\/\/\S+/g, ' ')
            .replace(/[*_`#>]/g, '')
            .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    /** Crea el avatar y devuelve { el, poner, hablar, callar, vozActiva }. */
    function construir(opts) {
        opts = opts || {};
        ponerCSS();
        const el = document.createElement('div');
        el.className = 'menaje-avatar' + (opts.grande ? ' av-grande' : '');
        el.dataset.estado = 'reposo';
        el.innerHTML = SVG +
            '<div class="av-info"><div class="av-nombre">Mena · asistente virtual</div>' +
            '<div class="av-estado" aria-live="polite"><span class="av-txt"></span><span class="av-puntos">…</span></div></div>' +
            '<button type="button" class="av-voz" aria-pressed="false" aria-label="Activar o desactivar la voz del asistente">🔊</button>';

        const txt = el.querySelector('.av-txt');
        const boca = el.querySelector('.av-boca');
        const dientes = el.querySelector('.av-dientes');
        const btnVoz = el.querySelector('.av-voz');
        const hayVoz = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
        if (!hayVoz) btnVoz.style.display = 'none';

        // La voz viene activada; la eleccion del usuario se recuerda (try/catch: puede fallar).
        let vozActiva = true;
        try { if (localStorage.getItem('menaje:avatar:voz') === 'off') vozActiva = false; } catch (e) { /* sin persistencia */ }
        function pintarVoz() {
            btnVoz.setAttribute('aria-pressed', String(vozActiva));
            btnVoz.textContent = vozActiva ? '🔊' : '🔇';
            btnVoz.title = vozActiva ? 'Voz activada (clic para silenciar)' : 'Voz desactivada (clic para activar)';
        }
        pintarVoz();

        let timerHabla = null;
        let timerBoca = null;
        let turno = 0; // invalida callbacks de respuestas anteriores

        function bocaNivel(i) {
            const f = formaBoca(i);
            boca.setAttribute('d', f.boca);
            dientes.setAttribute('d', f.dientes);
        }
        function animarBoca(on) {
            clearInterval(timerBoca);
            if (!on) { bocaNivel(0); return; }
            timerBoca = setInterval(() => bocaNivel(1 + Math.floor(Math.random() * (FORMAS.length - 1))), 130);
        }
        function poner(estado) {
            el.dataset.estado = estado;
            txt.textContent = TEXTO[estado];
            animarBoca(estado === 'hablando');
        }
        poner('reposo');

        // Prefiere una voz masculina en espanol; si no hay, usa otra y baja el tono.
        let voz = null;
        let vozEsMasculina = false;
        function elegirVoz() {
            if (!hayVoz) return;
            const lista = window.speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
            const masc = /raul|raúl|pablo|jorge|diego|carlos|juan|alvaro|álvaro|andres|andrés|miguel|enrique|male|hombre/i;
            const pref = ['es-PE', 'es-MX', 'es-US', 'es-419', 'es-CO', 'es-ES'];
            const rango = (v) => { const i = pref.indexOf(v.lang.replace('_', '-')); return i < 0 ? 99 : i; };
            lista.sort((a, b) => (masc.test(b.name) - masc.test(a.name)) || (rango(a) - rango(b)));
            voz = lista[0] || null;
            vozEsMasculina = !!(voz && masc.test(voz.name));
        }
        if (hayVoz) {
            elegirVoz();
            window.speechSynthesis.addEventListener('voiceschanged', elegirVoz);
        }

        function callar() {
            clearTimeout(timerHabla); turno++;
            if (hayVoz) window.speechSynthesis.cancel();
        }

        btnVoz.addEventListener('click', () => {
            vozActiva = !vozActiva;
            pintarVoz();
            try { localStorage.setItem('menaje:avatar:voz', vozActiva ? 'on' : 'off'); } catch (e) { /* ok */ }
            if (!vozActiva) { callar(); poner('reposo'); }
        });

        function hablar(texto) {
            clearTimeout(timerHabla);
            const mio = ++turno;
            poner('hablando');
            const limpio = limpiar(texto);
            const minimo = Math.min(9000, Math.max(1500, String(texto).length * 45));
            let duracion = minimo;

            if (vozActiva && hayVoz && limpio) {
                const sy = window.speechSynthesis;
                sy.cancel();
                const t0 = Date.now();
                // Si la voz falla o termina muy rapido, la boca sigue el tiempo minimo de lectura.
                const fin = () => { setTimeout(() => { if (mio === turno) poner('reposo'); }, Math.max(0, minimo - (Date.now() - t0))); };
                // Se lee por frases: Chrome corta los textos largos a mitad.
                const frases = (limpio.match(/[^.!?;:]+[.!?;:]?/g) || [limpio]).map((s) => s.trim()).filter(Boolean);
                let leidas = 0;
                frases.forEach((f) => {
                    const u = new SpeechSynthesisUtterance(f);
                    u.lang = voz ? voz.lang : 'es-ES';
                    if (voz) u.voice = voz;
                    u.rate = 1;
                    u.pitch = vozEsMasculina ? 1 : 0.8;
                    u.onend = u.onerror = () => { leidas++; if (leidas >= frases.length) fin(); };
                    sy.speak(u);
                });
                duracion = Math.min(90000, Math.max(4000, limpio.length * 90)); // red de seguridad
            }
            timerHabla = setTimeout(() => { if (mio === turno) poner('reposo'); }, duracion);
        }

        window.addEventListener('beforeunload', () => { if (hayVoz) window.speechSynthesis.cancel(); });

        return {
            el,
            poner(estado) { clearTimeout(timerHabla); turno++; poner(estado); },
            hablar,
            callar,
            vozActiva: () => vozActiva
        };
    }

    /** Monta el avatar dentro de un contenedor (modulo "Mena IA"). */
    function montar(contenedor, opts) {
        const ctl = construir(opts);
        contenedor.appendChild(ctl.el);
        return ctl;
    }

    window.MenajeAvatar = { construir, montar };

    // ---- Widget flotante: se engancha solo cuando existe su cabecera ----
    function enganchar() {
        const header = document.querySelector('.chat-widget .chat-header');
        if (!header || document.querySelector('.menaje-avatar')) return false;

        const ctl = construir({});
        header.insertAdjacentElement('afterend', ctl.el);

        // Pensando: observa el indicador de escritura del chat.
        const typing = document.getElementById('typing-indicator');
        if (typing) {
            new MutationObserver(() => {
                if (typing.style.display !== 'none') { ctl.callar(); ctl.poner('pensando'); }
            }).observe(typing, { attributes: true, attributeFilter: ['style'] });
        }

        // Hablando: observa los mensajes nuevos del asistente.
        const msgs = document.getElementById('chat-messages');
        let listo = false;
        setTimeout(() => { listo = true; }, 600); // ignora el historial restaurado al abrir la pagina
        if (msgs) {
            new MutationObserver((muts) => {
                if (!listo) return;
                for (const m of muts) {
                    for (const n of m.addedNodes) {
                        if (n.nodeType !== 1) continue;
                        if (n.classList.contains('bot-message') && !n.dataset.silencio) {
                            const t = n.querySelector('.message-content');
                            ctl.hablar((t ? t.textContent : '').trim());
                        } else if (n.classList.contains('bot-error-message')) {
                            ctl.poner('reposo');
                        }
                    }
                }
            }).observe(msgs, { childList: true });
        }
        return true;
    }

    function iniciar() {
        if (!document.getElementById('chat-container')) return; // paginas sin widget (p. ej. Mena IA)
        let intentos = 0;
        const t = setInterval(() => {
            if (enganchar() || ++intentos > 40) clearInterval(t);
        }, 250);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
