/**
 * mena-page.js
 * Modulo "Mena IA": chat de pantalla completa con historial de conversaciones.
 * Usa el MISMO endpoint del widget (POST /api/ia/chat, RF-DL-02). Las conversaciones se
 * guardan en el navegador (localStorage, por usuario); la conversacion activa se comparte
 * con el widget flotante a traves de sessionStorage, asi que se puede seguir en ambos.
 * No agrega API ni tablas nuevas.
 */
(function () {
    'use strict';
    if (typeof Auth === 'undefined' || !Auth.requireAuth('cliente')) return;

    const $ = (id) => document.getElementById(id);
    const API = '/api/ia/chat';
    const CI = window.ClienteIA;
    const uid = window.IAAuth.getUserId() ?? 'anon';
    const KEY_SS = `menaje:chat:${uid}`;          // historial que usa el widget
    const KEY_VIN = `menaje:mena:vinculo:${uid}`; // conversacion a la que pertenece
    const KEY_CV = `menaje:mena:convs:${uid}`;    // lista de conversaciones
    const MAX_CONVS = 50;
    const MAX_TURNOS = 100;

    const msgs = $('mena-msgs');
    const scroll = $('mena-scroll');
    const input = $('mena-input');
    const btnEnviar = $('mena-send');
    const btnMic = $('mena-mic');
    const bienvenida = $('mena-welcome');
    const barra = $('mena-chipbar');
    const btnAbajo = $('mena-down');
    const hist = $('mena-hist');
    const lista = $('mena-lista');

    let convs = [];
    let activaId = null;   // null = conversacion nueva, todavia sin guardar
    let historial = [];    // turnos { usuario, ia, timestamp } de la conversacion activa
    let ocupado = false;
    let reloj = null;
    const avatar = window.MenajeAvatar.montar($('mena-avatar-slot'), { grande: true });

    // ---------- Texto: escapa y aplica un subconjunto de Markdown ----------
    function escapar(t) { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
    function enLinea(s) {
        return s
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/__(.+?)__/g, '<strong>$1</strong>')
            .replace(/(^|[\s(])\*(?!\s)(.+?)\*/g, '$1<em>$2</em>')
            .replace(/(^|[\s(])_(?!\s)(.+?)_/g, '$1<em>$2</em>');
    }
    function markdown(texto) {
        let out = '';
        let ls = null;
        const cerrar = () => { if (ls) { out += `</${ls}>`; ls = null; } };
        for (const l of escapar(String(texto ?? '')).split('\n')) {
            let m;
            if ((m = l.match(/^\s*[-*•]\s+(.*)/))) {
                if (ls !== 'ul') { cerrar(); out += '<ul>'; ls = 'ul'; }
                out += `<li>${enLinea(m[1])}</li>`;
            } else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
                if (ls !== 'ol') { cerrar(); out += '<ol>'; ls = 'ol'; }
                out += `<li>${enLinea(m[1])}</li>`;
            } else if ((m = l.match(/^#{1,4}\s+(.*)/))) {
                cerrar(); out += `<h4>${enLinea(m[1])}</h4>`;
            } else if (l.trim()) {
                cerrar(); out += `<p>${enLinea(l)}</p>`;
            } else { cerrar(); }
        }
        cerrar();
        return out;
    }

    // ---------- Mensajes en pantalla ----------
    function alFinal(suave) {
        scroll.scrollTo({ top: scroll.scrollHeight, behavior: suave ? 'smooth' : 'auto' });
    }
    function actualizarBotonAbajo() {
        const lejos = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 140;
        btnAbajo.classList.toggle('show', lejos);
    }
    scroll.addEventListener('scroll', actualizarBotonAbajo);
    btnAbajo.addEventListener('click', () => alFinal(true));

    function mensajeUsuario(texto) {
        const d = document.createElement('div');
        d.className = 'm-msg user';
        const b = document.createElement('div');
        b.className = 'm-bub';
        b.textContent = texto; // textContent: nunca HTML del usuario
        d.appendChild(b);
        msgs.appendChild(d);
        alFinal();
    }
    function mensajeBot(texto, esError) {
        const d = document.createElement('div');
        d.className = 'm-msg bot' + (esError ? ' error' : '');
        d.innerHTML = '<div class="m-ico" aria-hidden="true">M</div><div class="m-body"></div>';
        const cuerpo = d.querySelector('.m-body');
        cuerpo.innerHTML = markdown(texto);
        if (!esError) {
            const tools = document.createElement('div');
            tools.className = 'm-tools';
            const copiar = document.createElement('button');
            copiar.type = 'button';
            copiar.className = 'm-tool';
            copiar.textContent = '📋 Copiar';
            copiar.addEventListener('click', async () => {
                try { await navigator.clipboard.writeText(String(texto)); copiar.textContent = '✓ Copiado'; }
                catch (e) { copiar.textContent = 'No se pudo copiar'; }
                setTimeout(() => { copiar.textContent = '📋 Copiar'; }, 1600);
            });
            tools.appendChild(copiar);
            cuerpo.appendChild(tools);
        }
        msgs.appendChild(d);
        alFinal();
    }
    function vaciarPantalla() { msgs.querySelectorAll('.m-msg').forEach((n) => n.remove()); }
    function ocultarBienvenida() { bienvenida.style.display = 'none'; }
    function mostrarBienvenida() { bienvenida.style.display = ''; }

    function escribiendo(on) {
        clearInterval(reloj);
        const previo = $('mena-typing');
        if (previo) previo.remove();
        if (!on) return;
        const d = document.createElement('div');
        d.id = 'mena-typing';
        d.className = 'm-msg bot';
        d.innerHTML = '<div class="m-ico" aria-hidden="true">M</div><div class="m-typing"><span class="pt"><i></i><i></i><i></i></span><em id="mena-paso"></em></div>';
        msgs.appendChild(d);
        const paso = d.querySelector('#mena-paso');
        const t0 = Date.now();
        const pintar = () => { paso.textContent = CI ? CI.pasoEspera(Date.now() - t0) : 'Pensando…'; };
        pintar();
        reloj = setInterval(pintar, 500);
        alFinal();
    }

    // ---------- Barra de sugerencias sobre la caja de texto (igual que el widget) ----------
    const EJEMPLOS = [
        (CI && CI.SUGERENCIAS_CHAT[0]) || '¿Qué necesito para una boda de 100 personas?',
        (CI && CI.SUGERENCIAS_CHAT[1]) || '¿Tienen copas disponibles?',
        (CI && CI.SUGERENCIAS_CHAT[2]) || '¿Cómo funciona la garantía?',
        'Ayúdame a armar un presupuesto para un cumpleaños de 30 personas'
    ];
    function pintarBarra(items) {
        barra.textContent = '';
        for (const it of items) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'mena-chip';
            b.textContent = it.etiqueta;
            b.addEventListener('click', () => enviar(it.mensaje));
            barra.appendChild(b);
        }
        barra.style.display = items.length ? '' : 'none';
    }
    function barraEjemplos() {
        if (!historial.length) { pintarBarra([]); return; } // la bienvenida ya muestra las tarjetas
        pintarBarra(EJEMPLOS.slice(0, 3).map((q) => ({ etiqueta: q, mensaje: q })));
    }
    function barraProductos(productos) {
        const items = (productos || []).map((p) => ({
            etiqueta: p.nombre,
            mensaje: CI ? CI.mensajeSobreProducto(p.nombre) : p.nombre
        }));
        if (items.length) pintarBarra(items); else barraEjemplos();
    }

    // ---------- Conversaciones: almacenamiento ----------
    function cargarConvs() {
        try {
            const a = JSON.parse(localStorage.getItem(KEY_CV) || '[]');
            convs = Array.isArray(a) ? a.filter((c) => c && c.id && Array.isArray(c.historial)) : [];
        } catch (e) { convs = []; }
    }
    function guardarConvs() {
        convs.sort((a, b) => b.actualizado - a.actualizado);
        convs = convs.slice(0, MAX_CONVS);
        try { localStorage.setItem(KEY_CV, JSON.stringify(convs)); } catch (e) { /* sin persistencia */ }
    }
    /** Deja el historial activo disponible para el widget flotante. */
    function sincronizarWidget() {
        try {
            if (historial.length) sessionStorage.setItem(KEY_SS, JSON.stringify(historial.slice(-20)));
            else sessionStorage.removeItem(KEY_SS);
            if (activaId) sessionStorage.setItem(KEY_VIN, activaId); else sessionStorage.removeItem(KEY_VIN);
        } catch (e) { /* ok */ }
    }
    const activa = () => convs.find((c) => c.id === activaId) || null;
    const mismo = (a, b) => !!a && !!b && a.usuario === b.usuario && a.ia === b.ia;
    const nuevoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    function tituloDe(texto) {
        const t = String(texto).replace(/\s+/g, ' ').trim();
        return t.length > 42 ? t.slice(0, 41) + '…' : t;
    }
    function crearConv(turnos) {
        const ahora = Date.now();
        return { id: nuevoId(), titulo: tituloDe((turnos[0] && turnos[0].usuario) || 'Nueva conversación'),
            creado: ahora, actualizado: ahora, historial: turnos };
    }

    /** Si el usuario chateo en el widget, esa conversacion se une a la lista. */
    function importarDelWidget() {
        let ss = [];
        try { ss = JSON.parse(sessionStorage.getItem(KEY_SS) || '[]'); } catch (e) { return false; }
        if (!Array.isArray(ss) || !ss.length) return false;
        let vin = null;
        try { vin = sessionStorage.getItem(KEY_VIN); } catch (e) { /* ok */ }
        const conv = convs.find((c) => c.id === vin);
        if (conv) {
            const k = conv.historial.findIndex((t) => mismo(t, ss[0]));
            if (k >= 0) {
                const resto = conv.historial.slice(k);
                if (resto.every((t, i) => mismo(t, ss[i]))) { // el widget solo continuo esa conversacion
                    conv.historial = conv.historial.slice(0, k).concat(ss);
                    conv.actualizado = Date.now();
                    activaId = conv.id; historial = conv.historial;
                    guardarConvs();
                    return true;
                }
            }
        }
        const nueva = crearConv(ss);
        convs.unshift(nueva);
        activaId = nueva.id; historial = nueva.historial;
        guardarConvs();
        return true;
    }

    // ---------- Conversaciones: lista lateral ----------
    function grupoDe(ts) {
        const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        const dias = Math.floor((hoy - new Date(new Date(ts).setHours(0, 0, 0, 0))) / 86400000);
        if (dias <= 0) return 'Hoy';
        if (dias === 1) return 'Ayer';
        if (dias <= 7) return 'Últimos 7 días';
        return 'Anteriores';
    }
    function renderLista() {
        lista.textContent = '';
        if (!convs.length) {
            const v = document.createElement('p');
            v.className = 'mh-vacio';
            v.textContent = 'Tus conversaciones aparecerán aquí.';
            lista.appendChild(v);
            return;
        }
        let grupo = '';
        for (const c of convs) {
            const g = grupoDe(c.actualizado);
            if (g !== grupo) {
                grupo = g;
                const h = document.createElement('div');
                h.className = 'mh-grupo';
                h.textContent = g;
                lista.appendChild(h);
            }
            const it = document.createElement('div');
            it.className = 'mh-item' + (c.id === activaId ? ' active' : '');
            it.setAttribute('role', 'listitem');
            const t = document.createElement('button');
            t.type = 'button';
            t.className = 'mh-titulo';
            t.textContent = c.titulo;
            t.title = c.titulo;
            t.addEventListener('click', () => abrir(c.id));
            const acc = document.createElement('span');
            acc.className = 'mh-acc';
            const ren = document.createElement('button');
            ren.type = 'button'; ren.className = 'mh-ib'; ren.textContent = '✎';
            ren.title = 'Cambiar nombre'; ren.setAttribute('aria-label', 'Cambiar nombre de ' + c.titulo);
            ren.addEventListener('click', (e) => { e.stopPropagation(); renombrar(c.id); });
            const del = document.createElement('button');
            del.type = 'button'; del.className = 'mh-ib'; del.textContent = '🗑';
            del.title = 'Borrar conversación'; del.setAttribute('aria-label', 'Borrar ' + c.titulo);
            del.addEventListener('click', (e) => { e.stopPropagation(); borrar(c.id); });
            acc.appendChild(ren); acc.appendChild(del);
            it.appendChild(t); it.appendChild(acc);
            lista.appendChild(it);
        }
    }

    // ---------- Conversaciones: acciones ----------
    function cerrarPanel() { hist.classList.remove('open'); }

    function pintarConversacion() {
        vaciarPantalla();
        if (historial.length) {
            ocultarBienvenida();
            for (const t of historial) {
                if (t.usuario) mensajeUsuario(t.usuario);
                if (t.ia) mensajeBot(t.ia, false);
            }
        } else { mostrarBienvenida(); }
        barraEjemplos();
        alFinal();
        actualizarBotonAbajo();
    }
    function abrir(id) {
        const c = convs.find((x) => x.id === id);
        if (!c) return;
        avatar.callar(); avatar.poner('reposo');
        activaId = c.id; historial = c.historial;
        sincronizarWidget(); pintarConversacion(); renderLista(); cerrarPanel();
        input.focus();
    }
    function nueva() {
        avatar.callar(); avatar.poner('reposo');
        activaId = null; historial = [];
        sincronizarWidget(); pintarConversacion(); renderLista(); cerrarPanel();
        input.focus();
    }
    function borrar(id) {
        const c = convs.find((x) => x.id === id);
        if (!c || !window.confirm(`¿Borrar la conversación "${c.titulo}"? No se puede deshacer.`)) return;
        convs = convs.filter((x) => x.id !== id);
        guardarConvs();
        if (id === activaId) nueva(); else renderLista();
    }
    function renombrar(id) {
        const c = convs.find((x) => x.id === id);
        if (!c) return;
        const n = window.prompt('Nuevo nombre de la conversación:', c.titulo);
        if (n === null) return;
        const limpio = n.replace(/\s+/g, ' ').trim().slice(0, 60);
        if (limpio) { c.titulo = limpio; guardarConvs(); renderLista(); }
    }
    function limpiarMensajes() {
        if (!historial.length) return;
        if (!window.confirm('¿Limpiar todos los mensajes de esta conversación?')) return;
        avatar.callar(); avatar.poner('reposo');
        historial.length = 0;
        const c = activa();
        if (c) { c.actualizado = Date.now(); guardarConvs(); }
        sincronizarWidget(); pintarConversacion(); renderLista();
        input.focus();
    }
    function borrarTodo() {
        if (!convs.length || !window.confirm('¿Borrar TODO el historial de conversaciones? No se puede deshacer.')) return;
        convs = [];
        guardarConvs();
        nueva();
    }

    // ---------- Envio ----------
    async function enviar(textoDirecto) {
        const mensaje = (textoDirecto ?? input.value).trim();
        if (!mensaje || ocupado) return;

        avatar.callar();
        ocultarBienvenida();
        pintarBarra([]);
        mensajeUsuario(mensaje);
        input.value = '';
        ajustarAlto();
        ocupado = true;
        btnEnviar.disabled = true;
        escribiendo(true);
        avatar.poner('pensando');

        try {
            const resp = await fetch(API, {
                method: 'POST',
                headers: window.IAAuth.authHeaders({ 'Content-Type': 'application/json' }),
                // El usuario sale del JWT en el servidor; no se envia usuario_id.
                body: JSON.stringify({ mensaje, historico: historial.slice(-5) })
            });
            const body = await resp.json().catch(() => ({}));

            if (resp.status === 429) {
                const espera = parseInt(resp.headers.get('Retry-After') || '', 10);
                const cuando = Number.isFinite(espera) && espera > 0 ? `${espera} segundo${espera === 1 ? '' : 's'}` : 'unos segundos';
                escribiendo(false);
                mensajeBot(`⏳ Estoy recibiendo muchas preguntas a la vez. Vuelve a escribirme en ${cuando}.`, true);
                avatar.poner('reposo');
                barraEjemplos();
                return;
            }
            if (!resp.ok || body.success === false) {
                throw new Error(body.error || `Error ${resp.status}: ${resp.statusText}`);
            }

            const data = body.data || {};
            escribiendo(false);
            mensajeBot(data.respuesta, false);

            // Guarda el turno; la primera pregunta crea la conversacion y le da nombre.
            const turno = { usuario: mensaje, ia: data.respuesta, timestamp: data.timestamp };
            let c = activa();
            if (!c) {
                c = crearConv([]);
                c.titulo = tituloDe(mensaje);
                convs.unshift(c);
                activaId = c.id; historial = c.historial;
            }
            historial.push(turno);
            if (historial.length > MAX_TURNOS) historial.splice(0, historial.length - MAX_TURNOS);
            c.actualizado = Date.now();
            guardarConvs(); sincronizarWidget(); renderLista();

            barraProductos(data.productos_relacionados);
            avatar.hablar(String(data.respuesta ?? ''));
        } catch (err) {
            console.error('Error en Mena IA:', err);
            escribiendo(false);
            mensajeBot(`❌ ${err.message}. Por favor, intenta de nuevo.`, true);
            avatar.poner('reposo');
            barraEjemplos();
        } finally {
            escribiendo(false);
            ocupado = false;
            btnEnviar.disabled = false;
            input.focus();
        }
    }

    // ---------- Entrada de texto ----------
    function ajustarAlto() {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 170) + 'px';
    }
    input.addEventListener('input', ajustarAlto);
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); enviar(); }
    });
    btnEnviar.addEventListener('click', () => enviar());

    // ---------- Tarjetas de bienvenida ----------
    const ETIQUETAS = ['Para tu evento', 'Stock', 'Garantía', 'Presupuesto'];
    const cont = $('mena-sugs');
    EJEMPLOS.forEach((q, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mena-sug';
        const s = document.createElement('small');
        s.textContent = ETIQUETAS[i];
        b.appendChild(s);
        b.appendChild(document.createTextNode(q));
        b.addEventListener('click', () => enviar(q));
        cont.appendChild(b);
    });

    // ---------- Botones ----------
    $('mena-nueva').addEventListener('click', nueva);
    $('mena-limpiar').addEventListener('click', limpiarMensajes);
    $('mena-borrar-todo').addEventListener('click', borrarTodo);
    $('mena-hist-toggle').addEventListener('click', (e) => { e.stopPropagation(); hist.classList.toggle('open'); });
    document.addEventListener('click', (e) => {
        if (hist.classList.contains('open') && !hist.contains(e.target)) cerrarPanel();
    });

    // ---------- Dictado por voz (Web Speech del navegador: Chrome o Edge) ----------
    const dictado = CI ? CI.crearDictado(window.SpeechRecognition || window.webkitSpeechRecognition, 'es-PE') : null;
    if (dictado) {
        btnMic.style.display = '';
        btnMic.addEventListener('click', () => {
            if (dictado.activo) return dictado.detener();
            btnMic.setAttribute('aria-pressed', 'true');
            dictado.iniciar({
                onTexto: (t) => { input.value = t; ajustarAlto(); },
                onError: (c) => mensajeBot(`🎤 ${CI.mensajeErrorDictado(c)}`, true),
                onFin: () => { btnMic.setAttribute('aria-pressed', 'false'); input.focus(); }
            });
        });
    }

    // ---------- Inicio ----------
    cargarConvs();
    importarDelWidget(); // si hay una conversacion en curso del widget, se abre; si no, empieza una nueva
    sincronizarWidget();
    pintarConversacion();
    renderLista();
    input.focus();
})();
