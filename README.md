# Academia · repasos espaciados para iPhone

Registras tus temas y lo difíciles que son. Cada vez que estudias o repasas uno, dices cómo te ha ido, y Academia te dice **cuándo** repasarlo según una curva del olvido. No organiza tu día ni calcula cuánto tardas: solo te dice qué toca repasar y cuándo.

Es una web estática (PWA) sin servidor ni base de datos. Se instala en el iPhone desde Safari y funciona sin conexión. **Tus datos viven solo en tu dispositivo**: el repositorio contiene el código, nunca tus temas ni tus sesiones.

## Cómo se usa

1. **Temas.** Crea una asignatura y pega la lista de temas, uno por línea. Puedes poner la dificultad así: `Tema 3. Fotosíntesis | difícil`. Hay un prompt para que Claude saque la lista de tus apuntes.
2. **Registrar estudio.** Marca los temas que has estudiado o repasado y elige una valoración para cada uno:

   | Primera vez (estudiar) | Repaso |
   |---|---|
   | 😵 Muy difícil | 😵 No lo recordaba |
   | 😓 Difícil | 😓 Me costó |
   | 🙂 Normal | 🙂 Bien |
   | 😎 Fácil | 😎 Fácil |

   Cada botón enseña antes de pulsarlo en cuántos días sería el próximo repaso. El tiempo es opcional y solo sirve para el calendario de horas.
3. **Hoy.** Muestra los repasos que tocan, primero los atrasados, cada uno con su recuerdo estimado. Al repasar, intenta recordar antes de mirar los apuntes y valora con sinceridad.
4. **Calendario.** Indica cuántos repasos tocan cada día, cuáles hiciste y cuándo son los exámenes. De cada tema solo se ve el **próximo** repaso, porque el siguiente depende de cómo te vaya en ese.

## Tu forma de estudiar (v4.1)

### Perfil de estudiante
La primera vez que abres la app te pregunta tres cosas:
- a qué velocidad aprendes;
- si necesitas muchos o pocos repasos;
- si te gusta estudiar por vueltas.

También te pregunta qué actividades te gusta hacer. Con eso ajusta dos cosas:

| Respuesta | Qué cambia |
|---|---|
| Velocidad: despacio / normal / rápido | La estabilidad inicial de un tema (×0,8 / ×1 / ×1,25). Con despacio, los primeros repasos llegan antes. |
| Repasos: pocos / normal / muchos | El recuerdo objetivo: 80 / 85 / 90 %. Si lo subes, hay más repasos. |

Lo que dices de ti mismo es solo un **punto de partida**. Después mandan tus valoraciones, que corrigen la curva de cada tema. Puedes cambiar el perfil en Ajustes → «Perfil de estudiante».

### Combinación recomendada
Según lo que te gusta y el tipo de asignatura (teórica, práctica o mixta), la app propone una secuencia. Por ejemplo: lectura → esquemas → flashcards → repasar. Cada actividad lleva la etiqueta de cuánta evidencia la respalda:

- **Alta:** autoevaluarse (tests, flashcards, recitar o ejercicios) y repasar de forma espaciada. Fuente: Dunlosky et al., 2013.
- **Moderada:** explicarlo en voz alta y los mapas conceptuales. Fuentes: Dunlosky et al., 2013, y Nesbit y Adesope, 2006.
- **Baja:** subrayar, releer y resumir. Fuente: Dunlosky et al., 2013.
- **Sin estudios directos:** los esquemas.

Por eso la combinación **siempre incluye un paso de recordar sin mirar**, aunque no lo marques. Es una regla de la app, basada en esa revisión, no un resultado medido en ti.

### Vueltas y métodos
Al crear o editar una asignatura eliges cómo la vas a estudiar:
- **Por vueltas:** una pasada por todos los temas, luego la siguiente.
- **Tema a tema.**
- **Libre.**

También decides qué es una vuelta en esa asignatura. Puedes renombrar los pasos, cambiar su orden, borrarlos o añadir otros, por ejemplo: leer, esquematizar, hacer ejercicios, repasar ejercicios.

### Progreso del examen y boletines
La subpestaña **Progreso** de cada asignatura tiene:
- una tabla de temas × pasos que marcas con un toque (por ejemplo: tema 1, lectura y esquemas; tema 2, solo lectura);
- el siguiente paso que toca;
- tus **boletines**, con su número de ejercicios y un contador ±.

Marcar un paso no mueve la curva del olvido. La curva empieza cuando registras la sesión y la valoras. Al registrar estudio también puedes decir qué pasos hiciste.

### Prioridades con Claude
En Temas → «Prioridades de temas y apartados con Claude» copias un prompt. Lo pegas en Claude junto con tus apuntes y exámenes de otros años. Claude devuelve, en un formato fijo, la importancia de cada tema y de cada apartado (alta, media o baja) y el motivo. Lo pegas de vuelta en la app, revisas el resultado y lo aplicas.

Cómo afecta a los repasos:
- **Alta:** recuerdo objetivo +4 puntos, así que los repasos llegan antes. Cerca del examen, sus repasos se colocan los más próximos a la fecha. En el repaso aparece «★ Céntrate en» con sus apartados prioritarios.
- **Baja:** −5 puntos. **Se sigue repasando**, solo algo menos.

Ten en cuenta que es **la opinión de Claude** con lo que le diste. Puede leer mal un archivo o equivocarse con la frecuencia en los exámenes. Revísalo y cámbialo en cada tema si no te cuadra.

## Pestañas

| Pestaña | Qué hay |
|---|---|
| Hoy | Frase del día, anillo de repasos, cuenta atrás de exámenes, sobre de Biocromos, lista para repasar, lo hecho hoy y los próximos 7 días |
| Calendario | Mes con los repasos de cada día; al tocar un día ves su lista |
| Temas | Asignaturas → temas (con su curva, historial, «mover repaso» y prompts para Claude), exámenes y notas |
| Progreso | Memoria (recuerdo estimado y previsión a 14 días), horas (calendario de calor), números, jardín y cromos |
| Ajustes | Cómo se programan los repasos, pomodoro, umbrales del calendario de horas, copia de seguridad |

## El modelo, con honestidad

**Lo que está bien respaldado:** repartir el estudio en el tiempo (práctica espaciada) y recuperar de memoria (autoevaluarse) mejoran el recuerdo a largo plazo frente a estudiar todo seguido o releer. Así lo concluyen el metaanálisis de Cepeda et al. (2006, *Psychological Bulletin*) y la revisión de Dunlosky et al. (2013, *Psychological Science in the Public Interest*). La curva del olvido se remonta a Ebbinghaus (1885).

**La curva que usa la app** es la de potencia de FSRS v4, un programador de repasos de código abierto:

- R(t) = 1 / (1 + t / 9S), donde *t* son los días desde la última sesión y *S* la **estabilidad**, los días que tardas en bajar al 90 %.
- Te toca repasar cuando R baja a tu objetivo, el 85 % por defecto (ajustable del 70 al 95 %). El intervalo es 9S·(1/objetivo − 1).

**Lo que es heurístico** (reglas sencillas en el estilo de SM-2/Anki, **no** los parámetros optimizados de FSRS y **no** calibradas con tus datos):

| Regla | Valor por defecto |
|---|---|
| Estabilidad inicial según cómo te resultó estudiarlo (días) | Muy difícil 0,5 · Difícil 1 · Normal 2 · Fácil 4 |
| Dificultad del tema (multiplica la estabilidad) | Fácil ×1,25 · Media ×1 · Difícil ×0,8 |
| Crecimiento al repasar | Me costó ×1,4 · Bien ×2,2 · Fácil ×3,2 |
| «No lo recordaba» | La estabilidad pasa a ×0,4 |
| Momento del repaso | Si el recuerdo ya había bajado, crece algo más; si repasas muy pronto, menos (factor (1−R)/(1−objetivo), acotado a 0,25–2 y elevado a 0,6) |
| Límites | Intervalo de 1 a 180 días |

Además, justo después de cada sesión se asume que el recuerdo vuelve al 100 %, y el porcentaje que ves es una **estimación del modelo**, no una medida. Sirve para decidir cuándo repasar, no como un dato exacto de lo que sabes.

Con los valores por defecto, un tema de dificultad media en el que todo va «Bien» se repasa a los 3, 7, 15, 33, 73 y 161 días. Si siempre «te cuesta», a los 2, 2, 3, 4, 6 y 8 días.

### Ajustable

- **Curva del olvido** (por defecto): objetivo de retención e intervalo máximo. En «Ajustes avanzados» se pueden cambiar las reglas de la tabla.
- **Intervalos fijos**: escribes tus días (por ejemplo `1, 3, 7, 14, 30`).
  - **Bien** pasa al siguiente.
  - **Fácil** se salta uno.
  - **Me costó** repite el mismo.
  - **No lo recordaba** vuelve al primero.
- **Mover repaso**: cambias a mano la fecha del próximo repaso de un tema. Vale hasta que lo repases.
- **Ajustar al examen**: si un repaso cae el día del examen o después, se adelanta a los días previos. Se reparte en los últimos N días (3 por defecto), con los temas más frágiles más cerca del examen.

Todo se recalcula a partir del historial: si borras un registro o cambias un ajuste, los repasos se rehacen solos.

## Lo que se mantiene

- **Biocromos**: el día se completa cuando haces todos los repasos que tocan, o, si no toca ninguno, cuando estudias o repasas algo. Siguen los sobres de 5 cromos, la racha de 7 días, el sobre dorado al superar la nota objetivo, los cambios de repetidos y las colecciones.
- **Calendario de horas** (mes, año y siempre), estadísticas, **jardín** (una planta por asignatura que crece con lo que recuerdas y tiene sed si dejas repasos atrasados), **notas** con porcentajes, cuenta atrás, pomodoro y la frase del día.

## Si venías de la versión anterior

Al abrir la v4, la app hace lo siguiente:

- Guarda una **copia tal cual** de tus datos anteriores. Se puede descargar desde Ajustes → «Copia de la versión anterior».
- Conserva tus asignaturas, exámenes, notas y cromos.
- Mueve cada tema a su asignatura. La dificultad que tuviera se mantiene.
- Convierte las sesiones de cada tema en eventos de la curva. Para la valoración usa «cómo te resultó» si lo apuntaste, o la comprensión 1–5; si no había nada, cuenta como «Normal».
- Mantiene en el calendario de horas el tiempo de las sesiones sin tema.
- Descarta las tareas saltadas, el plan diario, las velocidades y la disponibilidad.

Al pasar de la v4 a la v4.1:

- La app te pide el perfil al abrirla.
- Las asignaturas sin pasos marcados reciben la combinación recomendada, que puedes cambiar.
- Tus temas y repasos no cambian.

En Ajustes → «Empezar de cero» puedes borrarlo todo menos los cromos.

## Estilo

El diseño imita el «Liquid Glass» de iOS en CSS: capas translúcidas con `backdrop-filter`, brillo en los bordes, una barra de pestañas flotante con una lente que se desliza y hojas de cristal. Es una aproximación propia, no los componentes de Apple. Si el navegador no tiene `backdrop-filter`, las capas se vuelven opacas para que se lea bien.

## Instalar en el iPhone

1. Abre la web de GitHub Pages del repositorio en **Safari**.
2. Pulsa Compartir → **Añadir a pantalla de inicio**.
3. Cuando salga «Hay una versión nueva», pulsa **Actualizar**.

Haz de vez en cuando una copia en Ajustes → «Guardar copia en Archivos».

## Desarrollo

```bash
npm test          # pruebas del motor de repasos, la migración, las notas y los cromos
npm run serve     # http://localhost:8000
```

| Archivo | Qué contiene |
|---|---|
| `js/srs.js` | Motor de repetición espaciada (curva, historial, agenda, examen) |
| `js/store.js` | Datos: IndexedDB con copia en localStorage, migración y registros |
| `js/app.js` | Interfaz |
| `js/rewards.js`, `js/grades.js`, `js/garden.js`, `js/coach.js` | Cromos, notas, plantas y prompts o frases |
| `sw.js` | Funcionamiento sin conexión. Cambia `VERSION` en cada despliegue. |
