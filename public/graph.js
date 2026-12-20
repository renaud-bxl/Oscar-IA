(() => {
  'use strict';
  const kinds = { project: 'Projet', note: 'Note', agent: 'IA', task: 'Tâche', file: 'Fichier' };
  const instances = new WeakMap();
  let serial = 0;
  function svg(tag, attrs, parent) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  }

  // Break long filenames as well as words. The measured label participates in layout.
  function label(title, big, context) {
    context.font = (big ? '600 14px' : '500 12.5px') + ' -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const width = s => context.measureText(s).width + s.length * .16;
    const max = big ? 170 : 134;
    const chars = Array.from(title.slice(0, 250));
    const lines = [];
    for (let row = 0; row < 2 && chars.length; row++) {
      let i = Math.min(chars.length, 48);
      while (i > 1 && width(chars.slice(0, i).join('') + (row && chars.length > i ? '…' : '')) > max) i--;
      if (!row && chars.length > i) {
        const word = chars.lastIndexOf(' ', i);
        if (word > i / 2) i = word;
      }
      const text = chars.splice(0, i).join('').trim();
      while (chars[0] === ' ') chars.shift();
      lines.push(text + (row && chars.length ? '…' : ''));
    }
    return { lines, half: Math.ceil(Math.max(28, ...lines.map(s => width(s)/2))) + 11 };
  }

  function build(input) {
    const context = document.createElement('canvas').getContext('2d');
    const nodes = [], edges = [], byId = new Map();
    for (const raw of input) {
      if (!raw || typeof raw.id !== 'string' || byId.has(raw.id)) continue;
      const type = Object.hasOwn(kinds, raw.type) ? raw.type : 'note';
      const text = String(raw.title || '').replace(/\s+/gu, ' ').trim() || 'Sans titre';
      const n = { raw, type, text, i:nodes.length, near:new Set(), edges:[], ...label(text, type==='project', context) };
      nodes.push(n);
      byId.set(raw.id, n);
    }
    for (const n of nodes) {
      for (const id of Array.isArray(n.raw.links) ? n.raw.links : []) {
        const m = byId.get(id);
        if (!m || m === n || n.near.has(m)) continue;
        n.near.add(m);
        m.near.add(n);
        const edge = { a:n, b:m, kind:n.type === 'project' ? m.type : n.type };
        edges.push(edge);
        n.edges.push(edge);
        m.edges.push(edge);
      }
    }
    for (const n of nodes) {
      n.r = n.type === 'project' ? 15 : 6 + Math.min(5, Math.sqrt(n.near.size) * 1.65);
      n.top = n.r + 10;
      n.bottom = n.r + 12 + n.lines.length * 16;
    }
    return { nodes, byId, edges };
  }

  // Deterministic spring layout. For large vaults, only check collisions in adjacent cells.
  function layout(nodes, edges, aspect) {
    const center = nodes.find(n => n.type === 'project') ||
      nodes.reduce((a,b) => a.near.size >= b.near.size ? a : b);
    const rest = nodes.filter(n=>n!==center);
    const stretch = Math.max(.85, Math.min(1.7, Math.sqrt(aspect)));
    const radius = Math.max(130, Math.sqrt(nodes.length) * 66);
    center.x = center.y = 0;
    rest.forEach((n, i) => {
      const t = rest.length === 1 ? -.22 : i * 2.39996323 - .62;
      const r = radius * Math.sqrt((i + 1) / rest.length);
      n.x = Math.cos(t) * r * stretch;
      n.y = Math.sin(t) * r / stretch;
    });
    const steps = nodes.length > 200 ? 44 : nodes.length > 80 ? 68 : 115;
    for (let step=0; step<steps; step++) {
      const cool = Math.max(0, 1 - step / (steps - 12));
      const grid = new Map();
      for (const n of nodes) {
        n.vx = -n.x * .012 * cool / stretch;
        n.vy = -n.y * .012 * cool * stretch;
      }
      for (const {a,b} of edges) {
        const dx = a.x - b.x, dy = a.y - b.y;
        const d = Math.hypot(dx / stretch, dy * stretch) || 1;
        const ideal = a === center || b === center ? Math.max(155, radius * .84) : 126;
        const k = .052 * cool * (d - ideal) / d;
        a.vx -= dx * k;
        a.vy -= dy * k;
        b.vx += dx * k;
        b.vy += dy * k;
      }
      for (const n of nodes) {
        const x = Math.floor(n.x / 226), y = Math.floor(n.y / 226);
        for (let i=x-1;i<=x+1;i++) for (let j=y-1;j<=y+1;j++) {
          const bucket = grid.get(i + ',' + j);
          if (!bucket) continue;
          for (const m of bucket) {
            const dx = n.x - m.x || .001, dy = n.y - m.y || .001;
            const d = Math.max(1, Math.hypot(dx / stretch, dy * stretch));
            const repel = Math.min(10, 22500 / (d*d)) * cool / d;
            n.vx += dx * repel;
            n.vy += dy * repel;
            m.vx -= dx * repel;
            m.vy -= dy * repel;
            const overlapX = n.half + m.half + 5 - Math.abs(dx);
            const overlapY = (dy > 0 ? n.top + m.bottom : m.top + n.bottom) + 10 - Math.abs(dy);
            if (overlapX <= 0 || overlapY <= 0) continue;
            const axis = overlapX < overlapY * 1.65 ? 'vx' : 'vy';
            const force = axis === 'vx' ? Math.sign(dx)*overlapX : Math.sign(dy)*overlapY;
            n[axis] += force * .46;
            m[axis] -= force * .46;
          }
        }
        const key = x + ',' + y;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(n);
      }
      for (const n of rest) {
        const k = Math.min(1, 21 / (Math.hypot(n.vx, n.vy) || 1));
        n.x += k * n.vx;
        n.y += k * n.vy;
      }
    }
    // At high densities a few labels can remain in contact. Sweep from left
    // to right and move only those labels to the nearest unoccupied band.
    let active = [];
    for (const n of nodes.slice().sort((a,b) => (a.x-a.half) - (b.x-b.half))) {
      active = active.filter(m => m.x+m.half > n.x-n.half);
      if (active.some(m => m.y+m.bottom > n.y-n.top && m.y-m.top < n.y+n.bottom)) {
        const intervals = active.map(m => [m.y-m.top-n.bottom-1, m.y+m.bottom+n.top+1])
          .sort((a,b) => a[0]-b[0]);
        let start = Infinity, end = -Infinity;
        for (const [a,b] of intervals) {
          if (a > end) {
            if (start < n.y && end > n.y) break;
            start = a;
          }
          end = Math.max(end, b);
        }
        n.y = n.y-start < end-n.y ? start : end;
      }
      active.push(n);
    }
  }

  function trace({a,b,path}) {
    const mx = (a.x+b.x)/2, my=(a.y+b.y)/2;
    const bend = .035 + ((a.i+b.i)%4)*.018;
    path.setAttribute('d', 'M'+a.x+' '+a.y+' Q'+(mx+(b.y-a.y)*bend)+' '+(my-(b.x-a.x)*bend)+' '+b.x+' '+b.y);
  }
  function place(n) {
    n.group.setAttribute('transform', 'translate('+n.x+' '+n.y+')');
  }

  window.drawGraph = function drawGraph(container, input, onSelect) {
    instances.get(container)?.destroy();
    container.replaceChildren();
    container.classList.add('graph');
    const {nodes, byId, edges} = build(input);
    if (!nodes.length) {
      const empty = document.createElement('p');
      empty.className = 'g-empty';
      empty.textContent = 'Ajoute une note pour commencer à relier tes idées.';
      container.append(empty);
      return {fit(){},focus(){},destroy(){empty.remove()}};
    }
    const uid = 'oscar-g-' + (++serial) + '-';
    const root = svg('svg', {class:'g-canvas', tabindex:0, role:'group',
      'aria-label':'Graphe du projet. Flèches pour naviguer, + et − pour zoomer, 0 pour recadrer.'}, container);
    const defs = svg('defs', {}, root);
    const world = svg('g', {}, root);
    const legend = document.createElement('div');
    legend.className = 'g-legend';
    container.append(legend);
    for (const [type, name] of Object.entries(kinds)) {
      if (!nodes.some(n => n.type === type)) continue;
      const tag = document.createElement('span');
      tag.className = 'g-' + type;
      tag.textContent = name;
      legend.append(tag);
      const gradient = svg('radialGradient', {id:uid+type, class:'g-'+type}, defs);
      for (const [offset,opacity] of [[0,.98],[.25,.36],[.62,.09],[1,0]]) {
        svg('stop', {offset, 'stop-color':'var(--g-ink)', 'stop-opacity':opacity}, gradient);
      }
    }
    const toolbar = document.createElement('div');
    toolbar.className = 'g-toolbar';
    container.append(toolbar);
    function control(text, path, callback) {
      const button = document.createElement('button');
      button.type = 'button';
      button.title = text;
      button.setAttribute('aria-label', text);
      button.addEventListener('click', callback);
      toolbar.append(button);
      const icon = svg('svg',{viewBox:'0 0 24 24', 'aria-hidden':true},button);
      svg('path',{d:path,stroke:'currentColor',fill:'none','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round'},icon);
    }
    control('Zoom arrière','M5 12h14',()=>zoom(.8));
    control('Zoom avant','M5 12h14M12 5v14',()=>zoom(1.25));
    control('Tout afficher','M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',()=>fit());

    let selected = null, lit = null, drag = null;
    const nodeByElement = new Map();
    function highlight(n) {
      if (lit === n) return;
      lit = n;
      for (const x of nodes) {
        x.group.classList.toggle('g-lit', n === x);
        x.group.classList.toggle('g-muted', !!n && x!==n && !n.near.has(x));
      }
      for (const e of edges) {
        const active = n === e.a || n === e.b;
        e.path.classList.toggle('g-lit', active);
        e.path.classList.toggle('g-muted', !!n && !active);
      }
    }
    function select(n, notify = false) {
      selected?.group.setAttribute('aria-pressed','false');
      selected = n;
      n?.group.setAttribute('aria-pressed','true');
      highlight(n);
      if (n && notify && typeof onSelect === 'function') onSelect(n.raw);
    }
    for (const e of edges) {
      e.path = svg('path',{class:'g-link g-'+e.kind}, world);
    }
    for (const n of nodes) {
      n.group = svg('g', {class:'g-node g-'+n.type, tabindex:0, role:'button',
        'aria-label':kinds[n.type]+' · '+n.text,'aria-pressed':'false'},world);
      nodeByElement.set(n.group,n);
      svg('title',{},n.group).textContent = n.text;
      svg('circle',{r:Math.max(22,n.r+7),fill:'transparent'},n.group);
      svg('circle',{r:n.r*5,fill:'url(#'+uid+n.type+')',class:'g-halo'},n.group);
      svg('circle',{r:n.r+4.5,class:'g-orbit'},n.group);
      svg('circle',{r:n.r,class:'g-core'},n.group);
      svg('circle',{r:n.r+9,class:'g-focus'},n.group);
      if(n.type==='project') svg('circle',{r:6,fill:'#fff','fill-opacity':.88},n.group);
      n.lines.forEach((s,i)=>{svg('text',{x:0,y:n.r+21+i*16},n.group).textContent = s;});
      n.group.addEventListener('pointerenter',()=>{ if(!drag) highlight(n); });
      n.group.addEventListener('pointerleave',()=>{ if(!drag) highlight(selected); });
      n.group.addEventListener('focus',()=>highlight(n));
      n.group.addEventListener('blur',()=>highlight(selected));
      n.group.addEventListener('click',e=>{ if(e.detail === 0) select(n,true); });
      n.group.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault(); e.stopPropagation(); select(n,true);}
      });
    }

    let scale = 1, baseScale = 1, px = 0, py = 0, laidOut = false;
    function project() {
      world.setAttribute('transform', 'translate('+px+' '+py+') scale('+scale+')');
    }
    function fit() {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      if (!laidOut) {
        layout(nodes, edges, w/h);
        nodes.forEach(place);
        edges.forEach(trace);
        laidOut = true;
      }
      const area = Math.max(64,h-Math.max(58,legend.offsetHeight+39));
      let x1=Infinity, x2=-Infinity, y1=Infinity, y2=-Infinity;
      for (const n of nodes) {
        x1 = Math.min(x1, n.x-n.half);
        x2 = Math.max(x2, n.x+n.half);
        y1 = Math.min(y1, n.y-n.top);
        y2 = Math.max(y2, n.y+n.bottom);
      }
      baseScale = scale = Math.min(1.18,Math.max(40,w-64)/(x2-x1),Math.max(40,area-52)/(y2-y1));
      px = w/2 - (x1+x2)/2*scale;
      py = area/2 - (y1+y2)/2*scale + 8;
      project();
    }
    function zoom(factor,x=container.clientWidth/2,y=container.clientHeight/2) {
      const target = Math.min(4,Math.max(baseScale*.38,scale*factor));
      px = x - (x-px)*target/scale;
      py = y - (y-py)*target/scale;
      scale = target;
      project();
    }
    root.addEventListener('wheel',e=>{
      e.preventDefault();
      if(drag) return;
      const rect = root.getBoundingClientRect();
      const delta = e.deltaY * (e.deltaMode ? 22 : 1);
      zoom(Math.exp(-Math.max(-180,Math.min(180,delta))*.0026),e.clientX-rect.left,e.clientY-rect.top);
    },{passive:false});
    root.addEventListener('pointerdown',e=>{
      if (e.button !== 0 || drag) return;
      const n = nodeByElement.get(e.target.closest('.g-node')) || null;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,n,ox:n?n.x:px,oy:n?n.y:py,moved:false};
      root.setPointerCapture(e.pointerId);
      if (n) highlight(n);
    });
    root.addEventListener('pointermove',e=>{
      if (!drag || drag.id!==e.pointerId) return;
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<4) return;
      drag.moved = true;
      root.classList.add('g-moving');
      if(drag.n) {
        drag.n.x=drag.ox+dx/scale;
        drag.n.y=drag.oy+dy/scale;
        place(drag.n);
        drag.n.edges.forEach(trace);
      } else {
        px=drag.ox+dx;
        py=drag.oy+dy;
        project();
      }
    });
    function end(e) {
      if (!drag || drag.id!==e.pointerId) return;
      const {n,moved}=drag;
      drag=null;
      root.classList.remove('g-moving');
      if(e.type==='pointerup' && !moved) select(n,true);
      else highlight(selected);
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) root.addEventListener(type,end);
    root.addEventListener('keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||drag) return;
      switch(e.key){
        case 'Escape': select(null); break;
        case '0': fit(); break;
        case '=': case '+': zoom(1.25); break;
        case '-': zoom(.8); break;
        case 'ArrowLeft': px+=35; break;
        case 'ArrowRight': px-=35; break;
        case 'ArrowUp': py+=35; break;
        case 'ArrowDown': py-=35; break;
        default: return;
      }
      e.preventDefault();
      project();
    });

    const observer = new ResizeObserver(fit);
    observer.observe(container);
    fit();
    const api = {
      fit,
      focus(id) {
        const n = byId.get(id);
        select(n || null);
        if (!n) return;
        px = container.clientWidth/2 - n.x*scale;
        py = container.clientHeight/2 - n.y*scale;
        project();
      },
      destroy() {
        observer.disconnect();
        if(instances.get(container) === api) instances.delete(container);
        root.remove();
        legend.remove();
        toolbar.remove();
      }
    };
    instances.set(container,api);
    return api;
  };
})();
