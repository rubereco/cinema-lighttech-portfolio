// Decap owns the draft. Only the ordered IDs of visible films are saved.
(function () {
  "use strict";
  if (!window.CMS) return;
  const h = window.h;
  const Control = window.createClass({
    getInitialState() {
      return { films: null, target: -1, notice: "" };
    },
    componentDidMount() {
      this.request = new AbortController();
      fetch("/data/films.json", { cache: "no-store", signal: this.request.signal })
        .then(response => {
          if (!response.ok) throw new Error("Film catalog unavailable");
          return response.json();
        })
        .then(({ films }) => this.setState({ films: new Map(films.map(f => [f.id, f])) }))
        .catch(error => {
          if (error.name !== "AbortError") this.setState({ error: true });
        });
    },
    componentWillUnmount() {
      this.request.abort();
      cancelAnimationFrame(this.frame);
    },
    ids() {
      const value = this.props.value;
      return value?.toJS ? value.toJS() : Array.from(value || []);
    },
    move(id, slot) {
      const ids = this.ids();
      const old = ids.indexOf(id);
      const film = this.state.films.get(id);
      if (slot !== null && !film?.poster) return;
      if (old >= 0) ids.splice(old, 1);
      // Slots refer to gaps before the dragged row is removed.
      if (slot !== null) {
        if (old >= 0 && old < slot) slot--;
        ids.splice(slot, 0, id);
      }
      this.props.onChange(ids);
      const result = slot === null ? "fuera del carrusel" : "posición " + (slot + 1);
      this.setState({ notice: (film?.title || id) + ", " + result });
    },
    // Hit-test the row under the pointer even while the handle has capture.
    slotAt(x, y) {
      const area = document.elementFromPoint(x, y)?.closest("[data-slot]");
      if (!area || !this.root.contains(area)) return -1;
      if (area.dataset.slot === "hidden") return null;
      const slot = Number(area.dataset.slot);
      if (area.tagName !== "LI") return slot;
      const rect = area.getBoundingClientRect();
      return slot + Number(y >= rect.top + rect.height / 2);
    },
    track() {
      const { x, y, scroller } = this.drag;
      const rect = scroller.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(innerHeight, rect.bottom);
      if (y < top + 44) scroller.scrollTop -= 9;
      else if (y > bottom - 44) scroller.scrollTop += 9;
      const target = this.slotAt(x, y);
      if (target !== this.state.target) this.setState({ target });
      this.frame = requestAnimationFrame(this.track);
    },
    start(event, id) {
      if (event.button !== 0 || !event.isPrimary || this.drag) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      let scroller = this.root.parentElement;
      while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) {
        scroller = scroller.parentElement;
      }
      this.drag = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY,
        scroller: scroller || document.scrollingElement };
      this.setState({ dragging: id });
      this.track();
    },
    endDrag(event) {
      if (this.drag?.pointer !== event.pointerId) return;
      cancelAnimationFrame(this.frame);
      const target = this.slotAt(event.clientX, event.clientY);
      if (event.type === "pointerup" && target !== -1) this.move(this.drag.id, target);
      this.drag = null;
      this.setState({ target: -1, dragging: null });
    },
    row(id, index, length) {
      const film = this.state.films.get(id);
      const shown = index !== null;
      const title = film?.title || id;
      const button = (text, label, slot, disabled = false) => h("button", {
        type: "button", disabled, title: label, "aria-label": label + " · " + title,
        onClick: () => this.move(id, slot),
      }, text);
      return h("li", {
        key: id, "data-slot": index ?? "hidden",
        className: "fo-row" + (shown && this.state.target === index ? " fo-before" : "") +
          (this.state.dragging === id ? " fo-dragging" : ""),
      },
      h("span", { "aria-hidden": true, className: "fo-grip", title: "Arrastrar",
        onPointerDown: event => film?.poster && this.start(event, id),
        onPointerMove: event => {
          if (this.drag?.pointer !== event.pointerId) return;
          this.drag.x = event.clientX;
          this.drag.y = event.clientY;
        },
        onPointerUp: this.endDrag, onLostPointerCapture: this.endDrag, onPointerCancel: this.endDrag,
      }, "⠿"),
      film?.poster && h("img", { alt: "", draggable: false, src: "/" + film.poster.replace(/^\/+/, "") }),
      h("div", { className: "fo-name" }, title,
        h("small", {}, !film ? "Ficha no disponible" : film.year + (film.poster ? "" : " · Sin póster"))),
      shown && film?.poster && button("↑", "Subir", index - 1, index === 0),
      shown && film?.poster && button("↓", "Bajar", index + 2, index === length - 1),
      shown ? button(film ? "Ocultar" : "Quitar", "Quitar del carrusel", null)
        : button("Mostrar", "Añadir al principio", 0, !film.poster));
    },
    render() {
      const { films, error, target, notice } = this.state;
      if (error) return h("p", { role: "alert" }, "No se pudieron cargar las películas. Recarga la página.");
      if (!films) return h("p", {}, "Cargando películas…");
      const ids = this.ids();
      const hidden = [...films.keys()].filter(id => !ids.includes(id));
      return h("div", { className: "film-order", ref: node => { this.root = node; } },
        h("p", {}, "Arrastra una película al lugar que quieras o usa las flechas. Guarda y publica para aplicar los cambios."),
        h("div", { role: "status" }, notice),
        h("section", { "data-slot": "hidden", className: target === null ? "fo-hide" : "" },
          h("h3", {}, "Ocultas · " + hidden.length),
          h("ul", {}, hidden.map(id => this.row(id, null))),
          h("small", {}, "Suelta aquí para ocultar. Las películas nuevas aparecen tras publicar y desplegar la ficha.")),
        h("section", { "data-slot": 0 },
          h("h3", {}, "En el carrusel · " + ids.length),
          h("ol", {}, ids.map((id, i) => this.row(id, i, ids.length))),
          h("div", { "data-slot": ids.length, className: "fo-last" + (target === ids.length ? " fo-before" : "") },
            ids.length ? "Soltar al final" : "Suelta aquí la primera película")));
    },
  });
  window.CMS.registerWidget("film-order", Control);
})();
