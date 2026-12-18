// Movimiento compartido. Mismos resortes en toda la app para que se sienta
// una sola interfaz y no doce pantallas animadas cada una a su manera.

export const spring = { type: 'spring', stiffness: 380, damping: 30 }
export const softSpring = { type: 'spring', stiffness: 220, damping: 26 }

// Contenedor que hace entrar a sus hijos en cascada.
export const stagger = (step = 0.05, delay = 0) => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren: delay } },
})

// Hijo de un contenedor en cascada: sube y aparece.
export const rise = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: softSpring },
}

// Elevación al pasar el cursor por una tarjeta.
export const lift = { y: -3, transition: spring }
