// Gestes sur les listes : toucher = détail, glisser à gauche = modifier, glisser à droite = supprimer
const THRESHOLD = 80;

export function enableSwipe(container, { item, onTap, onEdit, onDelete }) {
    if (!container) return;
    container.classList.add("swipe-list");
    let st = null;
    let justSwiped = false;

    container.addEventListener("pointerdown", (e) => {
        const el = e.target.closest(item);
        if (!el || (e.pointerType === "mouse" && e.button !== 0)) return;
        st = { el, x: e.clientX, y: e.clientY, dx: 0, drag: false, id: e.pointerId };
    });

    container.addEventListener("pointermove", (e) => {
        if (!st || e.pointerId !== st.id) return;
        const dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (!st.drag) {
            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                st.drag = true;
                try { container.setPointerCapture(e.pointerId); } catch (err) { /* sans importance */ }
                st.el.classList.add("swiping");
            } else return;
        }
        let x = dx;
        if (x < 0 && !onEdit) x = 0;
        if (x > 0 && !onDelete) x = 0;
        x = Math.max(-140, Math.min(140, x));
        st.dx = x;
        st.el.style.transform = `translateX(${x}px)`;
        st.el.style.setProperty("--dx", Math.abs(x) + "px");
        st.el.dataset.swipe = x <= -20 ? "left" : x >= 20 ? "right" : "";
    });

    const end = (e) => {
        if (!st || e.pointerId !== st.id) return;
        const { el, dx, drag } = st;
        st = null;
        if (!drag) return;
        justSwiped = true;
        setTimeout(() => { justSwiped = false; }, 350);
        el.classList.remove("swiping");
        el.style.transform = "";
        delete el.dataset.swipe;
        if (dx <= -THRESHOLD && onEdit) onEdit(el);
        else if (dx >= THRESHOLD && onDelete) onDelete(el);
    };
    container.addEventListener("pointerup", end);
    container.addEventListener("pointercancel", end);

    container.addEventListener("click", (e) => {
        if (justSwiped) { e.stopPropagation(); e.preventDefault(); return; }
        const el = e.target.closest(item);
        if (el && onTap) onTap(el);
    });
}
