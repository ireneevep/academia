# Academia · tu plan de estudio diario (iPhone)

Academia te dice **qué hacer cada día**: por ejemplo, «flashcards de los temas 4 y 5 de Biotecnología Vegetal» y «lectura del tema 2 de Transferencia de materia». Así no tienes que pensarlo tú. Tiene en cuenta tus horas de estudio, tus días libres y la fecha de cada examen. Cada vez que marcas algo o te saltas un día, el plan se rehace solo.

Es una web estática (PWA) sin servidor. Se instala en el iPhone desde Safari y funciona sin conexión. **Tus datos viven solo en tu dispositivo.**

## Cómo funciona

Cada asignatura pasa por tres fases.

1. **Fase fija**, en días que eliges tú. Por ejemplo, «leer todos los temas en 3 días y hacer los esquemas en 4».
   - Si la asignatura **tiene ejercicios**, después de los esquemas viene un bloque de ejercicios.
   - Ningún tema pasa al paso siguiente sin haber hecho el anterior.
   - Solo cuentan los días en que estudias: si marcas uno libre, el bloque se alarga un día.
   - Si te retrasas, lo pendiente se recoloca.
2. **Fase variable**. Al día siguiente de terminar el esquema de un tema (aunque queden esquemas de otros o sus ejercicios), el tema entra en rotación con sesiones de recuperación activa: recitar en voz alta, cuestionario, preguntas de examen o flashcards (las que actives).
   - En las asignaturas con ejercicios, cada sesión de teoría se alterna con una de **repasar ejercicios** o de **ejercicios nuevos**.
   - La técnica rota y nunca se repite dos veces seguidas en el mismo tema. Si puede, agrupa temas con la misma técnica el mismo día.
   - Puedes cambiar la técnica al hacer la tarea o elegirla para el próximo repaso de un tema.
   - Al terminar contestas **me lo sé**, **a medias** o **no me lo sé**:
     - «me lo sé» cuenta como **vuelta**. Se buscan una primera sesión y 3 repasos espaciados; el hueco depende de lo que falte para el examen;
     - «a medias» lo trae en 1-3 días;
     - «no me lo sé» lo trae al día siguiente.
3. **Días de repaso** antes del examen.
   - Esos días solo se estudia esa asignatura.
   - Cada día pasan todos los temas, empezando por los flojos, hasta llenar tus horas.
   - Si tienes exámenes de otros años, el primer día hay un **simulacro**.

Cada sesión tiene un botón **«Copiar prompt para Claude»** que pide preguntas, flashcards o ejercicios inventados sobre esos temas.

### Reparto de la carga

- **Como mucho N asignaturas al día** (Ajustes, 3 por defecto). La fase fija tiene preferencia para ocupar esos huecos. Si aun así un bloque no cabe, se alarga un poco y te avisa.
- **Carga pareja.** Primero se planifica cada cosa el día que le toca. Con eso se calcula la carga media de cada semana (±3 días) y se vuelve a planificar para acercarse a ella. Para equilibrar se adelanta algún repaso (como mucho un 30 % de su intervalo) o se retrasa ligeramente otro. Las tareas de la fase fija no se mueven fuera de su bloque. Nunca se pasa de tus horas del día.
- **¿Qué tal ayer?** Al abrir la app cada día te pregunta cómo llevaste el anterior:
  - «muy pesado» baja un 10 % la parte de tus horas que se llena con tareas, hasta un mínimo del 60 %;
  - «me sobró energía» la sube un 5 %, hasta el 100 %.

  Si encadenas días pesados te lo dice y te propone un día libre. Es una regla sencilla, no un modelo de fatiga.

### Registrar y cronometrar

- Con **+** (arriba a la derecha en Hoy y Calendario) registras algo que no estaba en el plan, o que ya hiciste: asignatura, qué (repaso con su técnica, lectura, esquema, ejercicios u otra cosa), temas, tiempo y día (hoy o ayer). El plan se reajusta. Por ejemplo, si ya repasaste el tema 4, no te lo vuelve a poner mañana.
- También puedes **empezar ahora** con cronómetro o **pomodoro** (25/5 por defecto). Sigue contando aunque cierres la app. Al terminar, eliges qué hiciste y cómo te fue.
- En **Calendario → Horas** tienes el mapa de horas del mes y del año: cuadraditos más oscuros cuantas más horas.
  - Cuenta el tiempo del cronómetro y el que apuntas con +; en pomodoro, solo la concentración.
  - Marcar una tarea como hecha no suma horas.

### Con honestidad

- Lo que tiene buena evidencia es practicar recordando en vez de releer y repartir los repasos en el tiempo ([Karpicke y Roediger 2008](https://doi.org/10.1126/science.1152408); [Dunlosky et al. 2013](https://doi.org/10.1177/1529100612453266)).
- El objetivo de vueltas viene de [Rawson y Dunlosky 2011](https://doi.org/10.1037/a0023956) y los huecos, de [Cepeda et al. 2008](https://doi.org/10.1111/j.1467-9280.2008.02209.x). Usan conceptos y datos sueltos, no temas enteros, así que no es un número universal.
- El ajuste por nota e importancia, el reparto exacto de los huecos, la rotación de técnicas y la alternancia teoría/ejercicios son una **heurística**, no un modelo validado. Que variar de técnica sea mejor por sí mismo no está demostrado: aquí se hace sobre todo para no aburrirse y para parecerse al examen.
- Los días lejanos del calendario suponen que cada repaso te sale bien. Si no, el tema vuelve antes.
- El plan solo es tan bueno como tus respuestas: «me lo sé» debería significar que lo has dicho o escrito sin mirar.

## Novedades de la 5.7

- **Mi calendario** (Calendario → Mi calendario): pega un plan hecho por ti y la app lo respeta día a día, en vez del automático, entre su primer y su último día. Antes de usarlo te enseña a qué asignaturas corresponde y qué añadiría.
  - Una fecha por línea (`2026-12-28`, o `2027-01-01 libre`) y debajo las tareas: `Biotec: esquema 5`, `boletín 6 (1/2)`, `repaso 1-4`, `repaso ejercicios 1-3 (25 min)`, `repaso 3 flojos`, `simulacro`. Se puede añadir `, mañana` o `, tarde`. Los minutos son por tema.
  - Si un esquema o un boletín se queda sin hacer, pasa a hoy. Un repaso saltado no se arrastra.
- **Repasar ejercicios** ya no significa rehacer el boletín entero: elige los importantes, los fallados o alguno nuevo.

## Novedades de la 5.6

- **Vueltas basadas en estudios**: por cada tema, una primera sesión (acertar cada idea 3 veces sin mirar; se le da un 50 % más de tiempo) y 3 repasos espaciados (acertarla una vez). Con un 10 o en un tema clave, una más; con un 7 o en un tema de poca importancia, una menos (mínimo 2).
- **Solo cuenta recordar**: suma vuelta el día en que respondes «me lo sé». Releer no suma, y dos sesiones el mismo día cuentan como una.
- **Huecos según el examen**: entre vueltas, un 20-40 % de los días que faltan si queda una semana, y un porcentaje menor si queda más.

## Novedades de la 5.5

- **Tareas imprevistas**: un trabajo o un recado con su duración y su día (en Hoy, en cualquier otro día, en el calendario o desde **+**). Ese tiempo se descuenta del estudio y el plan se recoloca; si no la haces, pasa al día siguiente.
- **Repasos desde el primer esquema**: cada tema empieza a repasarse al día siguiente de su esquema, aunque sigas con los demás. Hasta un tercio de cada día se reserva para los repasos que ya tocan. Son solo de teoría hasta que hagas los ejercicios del tema.

## Novedades de la 5.4

- **Vueltas por tema o por asignatura** (Asignatura → Fase fija):
  - **Por asignatura**, como hasta ahora: leer todos los temas, luego todos los esquemas y después los ejercicios.
  - **Por tema**: lectura y esquema de cada tema seguidos, que pueden ir el mismo día. Luego el siguiente tema, y los ejercicios todos juntos al final. Eliges cuántos días dar a leer y esquematizar todo, y cuántos a los ejercicios.

## Novedades de la 5.3

- **Para quien estudia de noche**: entre las 0:00 y las 6:00 (hora configurable en Ajustes → Organización), la app pregunta si sigues con el día anterior o empiezas el nuevo. Mientras no contestes, sigues en el de ayer; a partir de esa hora siempre es el día nuevo. En Hoy aparece un aviso 🌙 con un botón para empezar el día nuevo.
- **Importancia de cada tema** (poca, normal o ⭐ clave). Un tema clave tiene intervalos ×0,7 y sale dos veces al día en el repaso final; uno de poca importancia tiene intervalos ×1,35 y sale un día sí y otro no.
- **Cromos de arquitectura**: colección de todo el año con 20 cromos, de la fachada del Obradoiro y el Pórtico da Gloria a la Muralla de Lugo, el Panteón o el Eastgate Centre.

## Novedades de la 5.2.1

- **Bloques automáticos**: las tareas de la fase fija más largas que el «bloque máximo» (Ajustes → Organización; 60 min por defecto) se parten en bloques iguales. Por ejemplo, una lectura de 1 h 30 pasa a 2 × 45 min. La app los reparte para que los días queden parejos: el segundo bloque puede ir el mismo día o al siguiente, pero nunca antes que el primero. Cada bloque se marca por separado y el paso queda hecho al completar todos. Los repasos y simulacros no se parten.

## Novedades de la 5.2

- **Temas con y sin ejercicios**: en la asignatura marcas qué temas tienen ejercicios. Los que no los tienen se saltan ese paso y sus repasos son solo de teoría.
- **Tipo de examen** (test, preguntas cortas, desarrollo, problemas, oral): orienta la técnica de repaso. Por ejemplo, un examen tipo test favorece los cuestionarios, y uno solo de problemas hace dos sesiones de ejercicios por cada una de teoría.
- **Nota objetivo** (5–10): con un 10 los repasos están más seguidos y, en los días de repaso final, los temas flojos salen dos veces al día. Con un 7 están más espaciados y hay menos carga.
- **Cuándo empezar**: al poner examen y temas, la app recomienda cuándo empezar como tarde y cuántos días dar a cada bloque. Tiene en cuenta tus horas, tu ritmo, las demás asignaturas y la nota objetivo, con un 15 % de margen. Si vas tarde, dice cuántos repasos por tema caben. Es una heurística, no una garantía.
- **Subapartados y tamaño del tema**: un tema largo se divide en trozos, y cada subapartado es una tarea de la fase fija. El tema cuenta como leído cuando lo están todos. El tamaño (×0,5 a ×4) ajusta cuánto tiempo se reserva para ese tema.
- **Prompts para Claude**:
  - índice de la asignatura, en el formato que entiende la app;
  - flashcards para Anki (`anverso;reverso`);
  - mapa mental en Mermaid;
  - esquema, test, preguntas de desarrollo con rúbrica;
  - técnica Feynman y ejercicios.

  Todos piden basarse solo en tus apuntes y marcar con ⚠️ lo que falte. Revísalos igualmente: Claude puede equivocarse.
- **Semana en Hoy**: una franja con 7 días. Deslizando a los lados vas desde dos semanas atrás (lo que hiciste) hasta cuatro adelante (lo previsto).
- **Cromos**: uno por cada día en que terminas lo que tocaba y otro por cada 5 h estudiadas. Hay colecciones de temporada: Navidad, San Valentín, Entroido, Primavera, Verano, Samaín y Magosto.

## Pestañas

- **Hoy**: las tareas del día agrupadas por asignatura y técnica, lo que llevas hecho y, si te sobra tiempo, qué adelantar.
- **Calendario**: el plan de cada día (puedes tocar un día para cambiar sus horas o marcarlo libre) y el mapa de horas estudiadas del mes y del año.
- **Asignaturas**: el examen, la fase fija (fecha de inicio y días por bloque), los días de repaso, las técnicas, cuánto te lleva cada cosa y los temas.
- **Ajustes**: horas por día de la semana, copia de seguridad y cómo decide el plan.

## Si venías de la versión 4

La v5 es una reescritura centrada en el plan.

- **Se conservan** las asignaturas, los temas, la fecha de examen, las vueltas de lectura, esquemas y ejercicios que tenías marcadas y tus repasos.
- **Ya no están** los cromos, el jardín, las notas, los boletines y las clases.
- Antes de convertir los datos se guarda una copia tal cual. Puedes descargarla en Ajustes.

## Instalar en el iPhone

1. Abre la web de GitHub Pages del repositorio en **Safari**.
2. Pulsa Compartir y luego **Añadir a pantalla de inicio**.
3. Cuando salga «Hay una versión nueva», pulsa **Actualizar**.

## Desarrollo

```bash
npm test          # pruebas del motor del plan y de los datos
npm run serve     # http://localhost:8000
```

| Archivo | Qué contiene |
|---|---|
| `js/engine.js` | Motor del plan: fase fija, fase variable, días de repaso, técnicas y prompts |
| `js/own.js` | «Mi calendario»: lee tu plan y lo pone por encima del automático |
| `js/store.js` | Datos: IndexedDB con copia en localStorage, migración desde la v4, acciones |
| `js/app.js` | Interfaz |
| `sw.js` | Funcionamiento sin conexión. Cambia `VERSION` en cada despliegue. |
