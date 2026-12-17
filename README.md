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
2. **Fase variable**. Al día siguiente de terminar la fase fija de un tema, el tema entra en rotación con sesiones de recuperación activa: recitar en voz alta, cuestionario, preguntas de examen o flashcards (las que actives).
   - En las asignaturas con ejercicios, cada sesión de teoría se alterna con una de **repasar ejercicios** o de **ejercicios nuevos**.
   - La técnica rota y nunca se repite dos veces seguidas en el mismo tema. Si puede, agrupa temas con la misma técnica el mismo día.
   - Puedes cambiar la técnica al hacer la tarea o elegirla para el próximo repaso de un tema.
   - Al terminar contestas **me lo sé**, **a medias** o **no me lo sé**:
     - «me lo sé» aleja el siguiente repaso (1, 2, 4, 7, 12, 20 días…);
     - «a medias» lo acerca;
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

- Lo que tiene buena evidencia es practicar recordando en vez de releer y repartir los repasos en el tiempo (Roediger y Karpicke 2006; Cepeda et al. 2006; Dunlosky et al. 2013).
- Los intervalos concretos, la rotación de técnicas y la alternancia teoría/ejercicios son una **heurística**, no un modelo validado. Que variar de técnica sea mejor por sí mismo no está demostrado: aquí se hace sobre todo para no aburrirse y para parecerse al examen.
- Los días lejanos del calendario suponen que cada repaso te sale bien. Si no, el tema vuelve antes.
- El plan solo es tan bueno como tus respuestas: «me lo sé» debería significar que lo has dicho o escrito sin mirar.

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
| `js/store.js` | Datos: IndexedDB con copia en localStorage, migración desde la v4, acciones |
| `js/app.js` | Interfaz |
| `sw.js` | Funcionamiento sin conexión. Cambia `VERSION` en cada despliegue. |
