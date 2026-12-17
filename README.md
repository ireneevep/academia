# Academia · planificador académico para iPhone

A partir de tus exámenes, temas, velocidad de estudio y disponibilidad, Academia calcula cuántas horas necesitas, te dice si el plan cabe y genera una agenda diaria de tareas concretas que se recalcula sola cuando algo no sale como estaba previsto.

Es una web estática (PWA): no necesita servidor ni base de datos. Se instala en el iPhone desde Safari y funciona sin conexión. **Tus datos viven solo en tu dispositivo**: el repositorio contiene el código, nunca tus exámenes ni tus sesiones.

Esta es la **v3 «local primero»**: fases 1–6 del PRD (datos, motor, agenda, progreso y repasos), más fases automáticas, medición de tu ritmo por asignatura, check-in diario con técnicas de estudio adaptadas, prompts para Claude, jardín, estadísticas, pomodoro, calendarios de horas y curva del olvido. La sincronización con Supabase queda para después. La app no llama a ninguna IA: prepara los prompts para que los pegues tú en Claude con tus apuntes.

## Novedades de la v3.6

| Cambio | Qué hace |
|---|---|
| **Ritmo «Repartido» (por defecto)** | El temario se reparte a ritmo constante entre «Empiezo a estudiar» y «Termino el temario» (o el inicio del repaso final), en vez de llenar todas tus horas y acabar cuanto antes. Tus horas del horario tipo pasan a ser el máximo, no lo que se llena. Los repasos espaciados se añaden cuando tocan y, desde el día de fin, todo es repaso. |
| **Ritmo «Adelantar»** | El comportamiento anterior: llena las horas disponibles y acaba antes. Se elige en Ajustes → Ritmo. |
| **Si repartido no llega** | Primero prueba el mismo reparto un 15–100 % más rápido; si ni así llega a tiempo, usa «Adelantar» y lo avisa en el estado del plan. |
| **Días de repaso intenso** | En cada examen eliges cuántos días antes (0–7) son casi solo para esa asignatura; las demás suman como máximo los minutos que pongas (90 por defecto). Antes solo existía la víspera. |

En 137 planes aleatorios viables, «Repartido» pide de media ~2,1 h/día durante ~37 días y «Adelantar» ~4 h/día durante ~18 días (mismas horas totales). Hizo falta acelerar el ritmo en ~18 % de ellos y pasar a «Adelantar» en ~12 %, sobre todo con más asignaturas a la vez que el máximo por día. Son planes generados al azar, no datos de uso real.

**Contrapartida:** lo que se aprende al final del periodo tiene menos tiempo para repasos espaciados. El orden de los temas no cambia por esto: los temas de prioridad o dificultad claramente mayor (≥ 20 %) ya van antes, y el resto sigue el orden del temario porque suele haber dependencias entre temas.

## Novedades de la v3.5

| Cambio | Qué hace |
|---|---|
| **Ningún bloque por debajo del mínimo** | El trabajo de una asignatura en un día suma siempre al menos el bloque mínimo de Ajustes. Las «migas» (lo último de un tema, un repaso corto) se juntan con otro día de esa asignatura, se cambian por tiempo de otra asignatura que esté en los dos días, o se alargan para repasar. Comprobado en 3000 planes aleatorios con mínimo de 30 min, y en 600 con 15 y 45 min. |
| **Último recurso** | Si todos los días posibles están llenos (casi siempre en planes que ya no caben), la miga se junta con su asignatura aunque ese día se pase de tus horas en menos de un bloque mínimo; el día queda marcado como sobrecargado. Pasa en menos del 1 % de los planes. |
| **El día sin horario** | «Hoy» ya no pone horas ni minutos por tarea: muestra un bloque por asignatura con su tiempo orientativo y lo que toca. Tú decides el orden y el momento. Se quita el ajuste «Empiezo a estudiar a las». |

## Novedades de la v3.4

| Cambio | Qué hace |
|---|---|
| **Álbum grande** | 148 Biocromos en 9 colecciones (organismos modelo, la célula, moléculas, técnicas, genética, biotecnología vegetal, ómicas, hitos y científicas y científicos), numerados como un álbum de verdad. |
| **Sobres de 5 cromos** | Cada día completo abre un sobre de 5. En cada hueco, la mitad de las veces sale uno que ya tienes, así que hay muchos repetidos. 7 días seguidos dan un sobre con un raro seguro; superar tu objetivo, un sobre dorado con un legendario nuevo; completar una colección, un sobre de regalo. |
| **Cambiar repetidos** | 5 repetidos → 1 común que no tengas; 12 → 1 raro; 30 → 1 legendario. |
| **Frase del día** | En una tarjeta bajo la fecha, encima de la semana. Hay 80 y no se repite ninguna hasta que salen todas. La primera vez que abres la app cada día aparece con una animación. |

## Novedades de la v3.3

| Cambio | Qué hace |
|---|---|
| **Notas** | Exámenes → Notas. Por asignatura: apartados con su porcentaje (continua, prácticas, examen…), nota mínima opcional y las notas de cada prueba con su peso. Calcula la nota final o la media provisional, lo que necesitas en lo que te queda para tu objetivo y para el 5, y avisa si no llegas a un mínimo o si los porcentajes no suman 100 %. |
| **Biocromos** | Minijuego de colección: 30 cromos de biotecnología con un dato real cada uno. Completar todas las tareas del día abre un sobre; 7 días completos seguidos dan un cromo raro; superar tu nota objetivo (en un examen o en la nota final) da uno legendario. Álbum en Progreso → Cromos. |
| **Tu premio** | Al crear un examen (o en las notas de la asignatura) puedes poner un premio para ti; la app te lo recuerda en la cuenta atrás y te lo «entrega» si superas el objetivo. |

## Novedades de la v3.2

| Cambio | Qué hace |
|---|---|
| **Cuenta atrás** | En «Hoy»: «Te quedan 5 días para tu examen de…», con la fecha y las horas pendientes; los siguientes exámenes en burbujas. También en la ficha de cada examen. |
| **¿De dónde salen las velocidades?** | En Ajustes → Velocidades, una nota compara los valores de Comprensión con la velocidad de lectura medida (Brysbaert, 2019) y con el estimador de carga de trabajo de Rice/Wake Forest, y explica sus límites. |

## Novedades de la v3.1

| Cambio | Cómo funciona |
|---|---|
| **Margen del 10 %** | El margen de seguridad pasa a ser un 10 % fijo (antes subía con la nota objetivo: 16 % con un 7, 22 % con un 9). Se cambia en Ajustes → Reparto diario (0–25 %). |
| **Cada tema a su ritmo** | Por defecto, los temas de una asignatura ya no avanzan a la par: el tema que va delante sigue por sus fases (esquemas, ejercicios…) mientras el siguiente empieza a leerse, y si es posible se combinan fases distintas el mismo día. «Por vueltas» (leer todo, luego esquematizar todo…) sigue como opción en el editor. Las horas totales y la viabilidad no cambian: solo el orden. |
| **Más fluida** | La animación de entrada solo se ve al cambiar de pantalla (antes se repetía con cada toque), las hojas no saltan arriba al valorar, se cierran con animación, y los botones responden al toque en iOS. |
| **Barra de pestañas estilo iOS** | Cápsula de cristal translúcido con iconos de contorno que se rellenan al seleccionarlos, una burbuja que se desliza a la pestaña activa y un botón circular de sesión junto a la barra. |

## Novedades de la v3

| Novedad | Cómo funciona |
|---|---|
| **Fases automáticas** | Por defecto solo indicas páginas y ejercicios de cada tema. Solo teoría → comprensión, esquemas, memorización y repasos. Teoría + ejercicios → todo (en examen de ejercicios, o mixto con menos de un 35 % de teoría, sin memorizar). Solo ejercicios (boletín) → resolverlos y repasarlos. «Personalizar fases» sigue disponible. Al actualizar, los exámenes que tenían las fases de serie de la v2 pasan a automáticas. |
| **Calcular cuánto tardo** | Por asignatura: un cronómetro de al menos 30 min de estudio normal; al pararlo indicas cuánto avanzaste, de qué parte y qué tal te resultó. La celda medida queda «calculada» y el resto de fases y dificultades de esa unidad se estiman como `referencia × r`, con r = medido ÷ referencia (media geométrica ponderada por minutos si hay varias mediciones, acotada entre ⅓ y 3). No pisa lo que pusiste a mano ni lo aprendido. Muestra las horas antes y después, y se puede deshacer o volver a «valores estándar». |
| **Por qué por tiempo y no por páginas** | Un bloque fijo de tiempo es comparable entre asignaturas, incluye el arranque y las pausas cortas que también tendrás en la agenda, y no empuja a correr para «acabar las 5 páginas». Con menos de 20 min avisa de que la medida es poco fiable. |
| **Check-in diario** | «¿Cómo estás hoy?»: ganas y concentración (1–5). Día flojo → versión suave (recuerdo activo de 20 min, test con Claude, pomodoros de 15/5) y botón «Aligerar hoy (−40 %)», que reparte lo que no hagas. Día con energía → empieza por lo más difícil y ejercicios tipo examen. |
| **Técnica por tarea** | Cada tarea trae una técnica (💡) según su fase, tu ánimo, tu entendimiento del tema y su dificultad, con su nivel de evidencia, la fuente y un prompt para Claude listo para copiar (test de 15 preguntas, mapa conceptual guiado, flashcards, Feynman, explicación a fondo, ejercicio modelo, ejercicios tipo examen). |
| **Día de comprensión profunda** | Si un tema tiene entendimiento medio ≤ 2/5 en sus últimas sesiones, Hoy propone dedicar un bloque solo a entenderlo (técnica Feynman + Claude), con botón para empezar 45 min. |
| **Lista de temas con Claude** | En el editor: «Copiar prompt para Claude» → lo pegas en Claude con tus apuntes y boletines → «Pegar respuesta». Entiende líneas `Nombre \| páginas \| ejercicios \| dificultad`, tablas markdown, rangos de páginas (12–30 = 19) y «?» para lo que Claude no vea. |
| **Jardín** | Cada examen es una planta (girasol, cactus, árbol, tulipán, helecho o lavanda, fija por examen). Crece con la fracción de horas hechas, se mustia tras 4 días sin estudiar esa asignatura y se «riega» estudiando. Los archivados pasan al invernadero. |
| **Estadísticas** | Progreso → Estadísticas por semana, mes, año o todo: horas (comparadas con el mismo tramo del periodo anterior), días, sesiones, media por sesión, horas por asignatura y por tipo de actividad, por día de la semana, cumplimiento de la agenda y entendimiento medio. |
| **Frase y reto del día** | Una frase distinta cada día y un reto según lo que tienes en la agenda («Hoy haz dos ejercicios tipo examen sin mirar la solución. ¡Siéntete lista!»). |

### Sobre las técnicas de estudio (qué está probado y qué no)

- **Evidencia alta**: test de práctica / recuerdo activo y práctica distribuida (Dunlosky et al., 2013, *Psychological Science in the Public Interest*, 14(1); Roediger y Karpicke, 2006; Cepeda et al., 2006). Las flashcards son una forma de las dos.
- **Evidencia moderada**: autoexplicación (Chi et al., 1994), preguntas «¿por qué?» y práctica intercalada (Dunlosky et al., 2013; Rohrer y Taylor, 2007), mapas conceptuales (Nesbit y Adesope, 2006; rinden más hechos de memoria: Karpicke y Blunt, 2011) y ejemplos resueltos (Sweller y Cooper, 1985).
- **No se sugieren** releer y subrayar como técnica principal: Dunlosky et al. (2013) les dan utilidad baja.
- **Criterio de la app, no evidencia**: las reglas que eligen técnica según tu ánimo (p. ej. bloques cortos y recuerdo activo en un día flojo), el −40 % de «Aligerar hoy», el umbral ≤ 2/5 de comprensión profunda y la extrapolación proporcional de la calibración. Son razonables, pero no están validadas: tómalas como sugerencias.
- El pomodoro es una herramienta de organización; no hay evidencia sólida de que su duración concreta (25/5) sea mejor que otras.

## Novedades de la v2

| Novedad | Cómo funciona |
|---|---|
| **Fases a tu medida** | Cada asignatura (examen) tiene sus fases por defecto y cada tema puede tener las suyas: Comprensión, Esquemas, Memorización, **Ejercicios prácticos**, Repasos de teoría y **Repasar ejercicios**. Una asignatura práctica puede ser «Comprensión → Esquemas → Ejercicios + Repasar ejercicios», sin memorizar. Solo se estiman y planifican las fases elegidas. Los temas llevan páginas y, aparte, número de ejercicios. |
| **Inicio y fin del temario** | Por examen: «Empiezo a estudiar» (antes no hay tareas) y «Termino el temario» (después solo repasos, simulacros y repaso final; sustituye a los días de repaso final). La prueba de viabilidad tiene en cuenta que lo que empieza tarde solo cabe en los días posteriores. |
| **Pomodoro y cronómetro** | Desde cualquier tarea o desde el botón «Sesión» (sesión libre, con o sin asignatura, tema y fase). El pomodoro (25/5 por defecto, descanso largo cada 4) solo cuenta los bloques de concentración y avisa con un sonido. Si la sesión libre tiene tema y fase, cuenta como avance y la agenda se recalcula. |
| **Valoración al terminar** | Dificultad que notaste (fácil/media/difícil), entendimiento (1–5) y esfuerzo (1–5). La **velocidad aprendida se separa por la dificultad que notaste**: un tema fácil que hiciste rápido solo abarata los temas fáciles, no los demás. Opcionalmente cambia la dificultad del tema y se recalcula solo lo que le queda. El entendimiento cuenta como media autoevaluación en el dominio y adelanta o retrasa el primer repaso. |
| **Calendario de horas** | Progreso → Horas de estudio: mes, año y «siempre», coloreados según las horas reales de cada día (umbrales 3 / 5 / 8 h, editables). Totales, días, media y racha. |
| **Curva del olvido** | Progreso → Curva del olvido: retención estimada por tema y por asignatura (media ponderada por extensión), gráfico de los últimos 30 días con proyección, y lista «Para repasar ya». Los temas más olvidados ganan prioridad en la agenda. |
| **Diseño** | Crema, blanco y amarillo suave, burbujas flotantes y el día en bloques por asignatura (desde la v3.5, sin horario). Modo oscuro cálido. |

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
| **Motor de horas** | Horas por fase (comprensión, esquemas, memorización, ejercicios prácticos y repasos espaciados de teoría y de ejercicios), más el repaso final y un margen de seguridad. Las fórmulas son las del PRD: el ejemplo de 150 páginas da 101,25 h de trabajo; con el margen del 10 %, 111,4 h (127 h con nota 9). |
| **Viabilidad** | Prueba de carga por plazos (primero el plazo más cercano) más una simulación día a día. Clasifica el plan en **Viable**, **Exigente** o **Inviable**, con números. Nunca recorta trabajo en silencio. |
| **Alternativas** | Añadir horas (búsqueda binaria), añadir días, menos días de repaso final, bajar la nota o reducir la profundidad en los temas de importancia baja. Cada una se calcula volviendo a ejecutar el motor y solo se aplica si la eliges. |
| **Agenda** | Hoy (bloques por asignatura y tira de días), Agenda (semana y mes), Progreso y Asignatura. Cada tarea explica por qué va ese día y de dónde salen sus minutos. |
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
| `js/coach.js` | Entrenadora: técnicas con su evidencia, sugerencia por tarea y ánimo, prompts para Claude, frases y retos |
| `js/garden.js` | Plantas del jardín (SVG generado) |
| `js/grades.js` | Cálculo de la nota final, provisional y lo que te falta |
| `js/rewards.js` | Biocromos: cartas, sobres, rachas y premios |
| `js/app.js` | Interfaz |
| `index.html`, `styles.css` | Estructura y diseño mobile-first con áreas seguras (isla dinámica, barra inferior), modo claro y oscuro |
| `sw.js`, `manifest.webmanifest` | Funcionamiento sin conexión e instalación |
| `icons/`, `splash/` | Iconos y pantallas de carga, generados con `npm run icons` |
| `tests/` | Pruebas del motor y de la v3 (fases automáticas, lista de Claude, calibración, migración, estadísticas, entrenadora, jardín) |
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
