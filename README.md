# Academia · planificador académico para iPhone

A partir de tus exámenes, temas, velocidad de estudio y disponibilidad, Academia calcula cuántas horas necesitas, te dice si el plan cabe y genera una agenda diaria de tareas concretas que se recalcula sola cuando algo no sale como estaba previsto.

Es una web estática (PWA): no necesita servidor ni base de datos. Se instala en el iPhone desde Safari y funciona sin conexión. **Tus datos viven solo en tu dispositivo**: el repositorio contiene el código, nunca tus exámenes ni tus sesiones.

Esta es la **v2 «local primero»**: fases 1–6 del PRD (datos, motor, agenda, progreso y repasos), más fases elegibles por asignatura y tema, fechas de inicio y fin, pomodoro, calendarios de horas y curva del olvido. La sincronización con Supabase y las funciones con IA quedan para después.

## Novedades de la v2

| Novedad | Cómo funciona |
|---|---|
| **Fases a tu medida** | Cada asignatura (examen) tiene sus fases por defecto y cada tema puede tener las suyas: Comprensión, Esquemas, Memorización, **Ejercicios prácticos**, Repasos de teoría y **Repasar ejercicios**. Una asignatura práctica puede ser «Comprensión → Esquemas → Ejercicios + Repasar ejercicios», sin memorizar. Solo se estiman y planifican las fases elegidas. Los temas llevan páginas y, aparte, número de ejercicios. |
| **Inicio y fin del temario** | Por examen: «Empiezo a estudiar» (antes no hay tareas) y «Termino el temario» (después solo repasos, simulacros y repaso final; sustituye a los días de repaso final). La prueba de viabilidad tiene en cuenta que lo que empieza tarde solo cabe en los días posteriores. |
| **Pomodoro y cronómetro** | Desde cualquier tarea o desde el botón «Sesión» (sesión libre, con o sin asignatura, tema y fase). El pomodoro (25/5 por defecto, descanso largo cada 4) solo cuenta los bloques de concentración y avisa con un sonido. Si la sesión libre tiene tema y fase, cuenta como avance y la agenda se recalcula. |
| **Valoración al terminar** | Dificultad que notaste (fácil/media/difícil), entendimiento (1–5) y esfuerzo (1–5). La **velocidad aprendida se separa por la dificultad que notaste**: un tema fácil que hiciste rápido solo abarata los temas fáciles, no los demás. Opcionalmente cambia la dificultad del tema y se recalcula solo lo que le queda. El entendimiento cuenta como media autoevaluación en el dominio y adelanta o retrasa el primer repaso. |
| **Calendario de horas** | Progreso → Horas de estudio: mes, año y «siempre», coloreados según las horas reales de cada día (umbrales 3 / 5 / 8 h, editables). Totales, días, media y racha. |
| **Curva del olvido** | Progreso → Curva del olvido: retención estimada por tema y por asignatura (media ponderada por extensión), gráfico de los últimos 30 días con proyección, y lista «Para repasar ya». Los temas más olvidados ganan prioridad en la agenda. |
| **Diseño** | Crema, blanco y amarillo suave, burbujas flotantes y una línea de tiempo del día con cápsulas de color y horas orientativas. Modo oscuro cálido. |

### Sobre la curva del olvido (léelo con espíritu crítico)

Usa la forma de potencia del algoritmo FSRS v4, R(t) = 1 / (1 + t / 9S), donde S (estabilidad) son los días que tarda la retención en caer al 90 %. S parte de 1,5 días × dificultad × extensión × entendimiento y crece con cada sesión espaciada, más cuanto más se había olvidado (efecto del espaciado); los tests la corrigen. **Las constantes son heurísticas: no están ajustadas con tus datos ni validadas experimentalmente.** Sirven para ordenar qué repasar, no para dar un porcentaje exacto. Con muchas sesiones registradas se podrían ajustar (por ejemplo, comparando la predicción con tus tests); eso queda pendiente.

## Instalar en el iPhone

1. Activa GitHub Pages: *Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save*. En un minuto la app queda en `https://ireneevep.github.io/academia/`.
2. Abre esa dirección en **Safari** → Compartir → **Añadir a pantalla de inicio** (en iOS 26 deja activado «Abrir como app web»).
3. Úsala siempre desde el icono: los datos de Safari y los de la app instalada están separados.

## Qué hace

| Parte | Qué hace |
|---|---|
| **Exámenes y temas** | Asignatura, fecha, tipo (test, desarrollo, ejercicios, casos, mixto), nota objetivo, importancia, dificultad y días de repaso final. Temas pegando una lista («Tema 1. Fotosíntesis — 23 págs»), con su dificultad, importancia y estado inicial (qué vueltas ya están hechas). |
| **Motor de horas** | Horas por fase (comprensión, esquemas, memorización, ejercicios prácticos y repasos espaciados de teoría y de ejercicios), más el repaso final y un margen de seguridad. Las fórmulas son las del PRD: el ejemplo de 150 páginas da 117,5 h, y 141 h con nota 9. |
| **Viabilidad** | Prueba de carga por plazos (primero el plazo más cercano) más una simulación día a día. Clasifica el plan en **Viable**, **Exigente** o **Inviable**, con números. Nunca recorta trabajo en silencio. |
| **Alternativas** | Añadir horas (búsqueda binaria), añadir días, menos días de repaso final, bajar la nota o reducir la profundidad en los temas de importancia baja. Cada una se calcula volviendo a ejecutar el motor y solo se aplica si la eliges. |
| **Agenda** | Hoy (línea de tiempo y tira de días), Agenda (semana y mes), Progreso y Asignatura. Cada tarea explica por qué va ese día y de dónde salen sus minutos. |
| **Tareas** | Empezar con temporizador, completar, completar en parte, saltar, mover de día, fijar y cambiar la duración. |
| **Reajuste** | Lo que no se hace vuelve a la bolsa de trabajo y se reparte entre los días que quedan, sin amontonarse en el día siguiente. |
| **Día libre** | Desde Hoy o desde el calendario del mes. Muestra su efecto («+14 min/día hasta el 12 de enero»), avisa si cae en la víspera de un examen o en su ventana final, y se puede deshacer. |
| **Repasos** | Repetición espaciada con intervalos que se duplican hasta la víspera del examen. Repaso extra si el dominio está por debajo del mínimo de tu nota; simulacros y revisión de errores en la ventana final. |
| **Velocidad aprendida** | Con 3 h registradas por fase y dificultad, y una diferencia de más del 15 %, la app propone la velocidad real. Tú la aceptas o la rechazas. |
| **Copia de seguridad** | Ajustes → Guardar copia en Archivos (JSON) y restauración. |

## Decisiones tomadas sobre las preguntas abiertas del PRD

- **Para enero:** versión local primero. Supabase llegará en una versión posterior.
- **Disponibilidad:** un horario global compartido, con excepciones por fecha y un tope opcional por asignatura en cada examen.
- **Boletines de ejercicios:** se cuentan por ejercicio: 15 / 25 / 40 min por ejercicio al hacerlos y 5 / 7,5 / 12 min al repasarlos, según la dificultad. Se ajusta en Ajustes. Los temas antiguos medidos en ejercicios siguen funcionando como antes.
- **Velocidades de esquemas, memorización y consolidación:** las de la tabla del PRD, como valores de partida editables. Se calibran con tus sesiones.
- **Supuestos propios** (no estaban en el PRD; todos son ajustables en el código del motor):
  - Tipo mixto: la parte de teoría pesa como un examen de desarrollo y la práctica como uno de ejercicios.
  - Los simulacros no se parten en bloques de 90 min.
  - Un repaso puede adelantarse hasta un cuarto del intervalo (máximo 3 días) si sobra tiempo, o más si la ventana final no da para todo.
  - El repaso dirigido solo se adelanta antes de la ventana final cuando hace falta, y solo en temas ya memorizados.
  - Ninguna tarea dura menos de 30 min, salvo que termine un trabajo ya empezado.
  - La víspera de un examen se reserva aunque ese examen ya no tenga tareas.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `js/planner.js` | **Motor**: funciones puras y deterministas (`estimateExam`, `checkFeasibility`, `schedule`, `plan`, `alternatives`, `learnSpeeds`). No usa red, reloj ni almacenamiento. |
| `js/store.js` | Datos: IndexedDB con copia en localStorage, y las acciones (completar, mover, fijar, día libre…) |
| `js/app.js` | Interfaz |
| `index.html`, `styles.css` | Estructura y diseño mobile-first con áreas seguras (isla dinámica, barra inferior), modo claro y oscuro |
| `sw.js`, `manifest.webmanifest` | Funcionamiento sin conexión e instalación |
| `icons/`, `splash/` | Iconos y pantallas de carga, generados con `npm run icons` |
| `tests/` | Pruebas del motor |
| `tools/make-icons.mjs` | Genera iconos y pantallas de carga |

## Pruebas

```bash
npm test
```

Comprueban los escenarios de referencia del PRD y las propiedades del motor en 1.000 casos aleatorios: determinismo, conservación de horas, capacidad diaria, plazos (incluidos los días de inicio y fin), orden de fases, espaciado, día anterior exclusivo, antiacumulación, viabilidad honesta, reajuste, monotonía y rendimiento (menos de 1 s con 6 exámenes y 80 temas). Se ejecutan solas en GitHub Actions en cada *push*.

## Publicar una versión nueva

1. Cambia `VERSION` en `sw.js` (y en `js/app.js` si quieres que se vea en Ajustes).
2. Sube los cambios a `main`.
3. Al abrir la app en el iPhone aparecerá «Hay una versión nueva · Actualizar».

## Limitaciones de iOS

| Limitación | Solución |
|---|---|
| Datos solo en el dispositivo; si borras el icono, se borran | Copia de seguridad en JSON (Ajustes) |
| Sin sincronización iPhone ↔ ordenador | Exportar e importar la copia; la sincronización real llegará con Supabase |
| Sin notificaciones push (requieren servidor) | Los avisos se ven al abrir la app |
