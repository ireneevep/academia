/* Academia · Biocromos: el minijuego de recompensas.
   - Completar todas las tareas del día → un sobre de 5 cromos.
   - Cada 7 días completos seguidos → un sobre especial con un cromo raro seguro.
   - Superar la nota objetivo de un examen o de una asignatura → un sobre dorado con un legendario nuevo y tu premio.
   - Completar una colección → un sobre de regalo.
   - Los repetidos salen mucho (como en los álbumes de verdad); se cambian: 5 repetidos → un común nuevo, 12 → un raro nuevo.
   Código puro y determinista (misma fecha, mismo sobre): decide qué se gana; la app lo muestra. */

export const RARITY = { comun: 'Común', rara: 'Rara', legendaria: 'Legendaria' };
export const PACK_SIZE = 5;
export const REPEAT_BIAS = 0.5;          // en cada hueco, 50 % de veces sale uno que ya tienes
export const TRADE = { comun: 5, rara: 12, legendaria: 30 };

export const COLLECTIONS = [
  ['org', 'Organismos modelo'], ['cel', 'La célula'], ['mol', 'Moléculas de la vida'], ['lab', 'Técnicas de laboratorio'],
  ['gen', 'Genética e ingeniería genética'], ['veg', 'Biotecnología vegetal'], ['omic', 'Ómicas y bioinformática'],
  ['hit', 'Hitos de la biotecnología'], ['sci', 'Científicas y científicos']
];
export const COLLECTION = Object.fromEntries(COLLECTIONS);

// [id, rareza, colección, emoji, nombre, dato]
const RAW = [
  // ---------------------------------------------------------------- organismos modelo
  ['arabidopsis', 'comun', 'org', '🌱', 'Arabidopsis thaliana', 'La planta modelo por excelencia: ciclo corto y genoma pequeño. Fue el primer genoma vegetal secuenciado (2000).'],
  ['ecoli', 'comun', 'org', '🦠', 'Escherichia coli', 'Bacteria modelo y fábrica de proteínas: la insulina humana recombinante producida en E. coli se aprobó en 1982.'],
  ['levadura', 'comun', 'org', '🍞', 'Saccharomyces cerevisiae', 'La levadura del pan y la cerveza fue el primer eucariota con el genoma secuenciado completo (1996).'],
  ['elegans', 'comun', 'org', '🪱', 'Caenorhabditis elegans', 'Gusano con un linaje celular conocido célula a célula: 959 células somáticas en el hermafrodita adulto.'],
  ['drosophila', 'comun', 'org', '🪰', 'Drosophila melanogaster', 'Con ella Thomas H. Morgan mostró que los genes están en los cromosomas. Nobel de Medicina 1933.'],
  ['pezcebra', 'comun', 'org', '🐟', 'Pez cebra', 'Danio rerio: sus embriones son transparentes y se desarrollan fuera de la madre, ideales para ver el desarrollo en directo.'],
  ['raton', 'comun', 'org', '🐭', 'Ratón de laboratorio', 'Mus musculus. La inactivación dirigida de genes en ratones («knockout») dio el Nobel de Medicina 2007.'],
  ['bsubtilis', 'comun', 'org', '🧫', 'Bacillus subtilis', 'Bacteria Gram positiva modelo. Ante el estrés forma endosporas muy resistentes.'],
  ['chlamy', 'comun', 'org', '🟢', 'Chlamydomonas reinhardtii', 'Alga verde unicelular con dos flagelos: modelo para estudiar la fotosíntesis y los cilios.'],
  ['musgo', 'comun', 'org', '🌿', 'Physcomitrium patens', 'Musgo modelo: su recombinación homóloga es tan eficiente que permite inactivar genes concretos con facilidad.'],
  ['xenopus', 'comun', 'org', '🐸', 'Xenopus laevis', 'Sus ovocitos gigantes sirven para expresar proteínas como canales iónicos. Con ranas, Gurdon demostró la clonación nuclear.'],
  ['neurospora', 'comun', 'org', '🍄', 'Neurospora crassa', 'Con este hongo, Beadle y Tatum propusieron «un gen, una enzima». Nobel de Medicina 1958.'],
  ['lambda', 'comun', 'org', '🛸', 'Bacteriófago λ', 'Virus de E. coli que puede elegir entre el ciclo lítico y el lisogénico: modelo clásico de regulación génica.'],
  ['benthamiana', 'comun', 'org', '🍂', 'Nicotiana benthamiana', 'Pariente del tabaco muy usado para producir proteínas en pocos días por agroinfiltración de las hojas.'],
  ['arrozmodelo', 'comun', 'org', '🌾', 'Oryza sativa', 'El arroz fue el primer cereal con borradores de genoma publicados (2002).'],
  ['maiz', 'rara', 'org', '🌽', 'Zea mays', 'El maíz se domesticó en México a partir del teosinte, una gramínea silvestre muy distinta en apariencia.'],
  // ---------------------------------------------------------------- la célula
  ['ribosoma', 'comun', 'cel', '🧶', 'Ribosoma', 'Traduce el ARNm a proteína. Su estructura atómica dio el Nobel de Química 2009 (Ramakrishnan, Steitz y Yonath).'],
  ['cloroplasto', 'comun', 'cel', '🍃', 'Cloroplasto', 'Procede de una cianobacteria por endosimbiosis y conserva su propio genoma.'],
  ['mitocondria', 'comun', 'cel', '🔋', 'Mitocondria', 'Tiene su propio ADN, que en la mayoría de los animales se hereda solo por vía materna.'],
  ['membrana', 'comun', 'cel', '🫧', 'Membrana plasmática', 'Modelo de mosaico fluido (Singer y Nicolson, 1972): proteínas que se mueven en una bicapa de lípidos.'],
  ['golgi', 'comun', 'cel', '📦', 'Aparato de Golgi', 'Modifica y reparte proteínas. Camillo Golgi compartió el Nobel de 1906 con Ramón y Cajal.'],
  ['reticulo', 'comun', 'cel', '🏭', 'Retículo endoplasmático rugoso', 'Sus ribosomas sintetizan las proteínas que se secretan o van a membranas.'],
  ['lisosoma', 'comun', 'cel', '♻️', 'Lisosoma', 'Orgánulo digestivo con enzimas que trabajan a pH ácido. Christian de Duve, Nobel 1974.'],
  ['citoesqueleto', 'comun', 'cel', '🕸️', 'Microtúbulos', 'Polímeros de tubulina: forman el huso mitótico y las vías por las que viajan las vesículas.'],
  ['pared', 'comun', 'cel', '🧱', 'Pared celular vegetal', 'Microfibrillas de celulosa en una matriz de hemicelulosas y pectinas.'],
  ['vacuola', 'comun', 'cel', '💧', 'Vacuola central', 'En las células vegetales mantiene la turgencia; su membrana se llama tonoplasto.'],
  ['nucleosoma', 'comun', 'cel', '🧵', 'Nucleosoma', 'Unos 147 pares de bases de ADN enrollados alrededor de un octámero de histonas.'],
  ['apoptosis', 'comun', 'cel', '🍂', 'Apoptosis', 'Muerte celular programada y ordenada, ejecutada por proteasas llamadas caspasas.'],
  ['madre', 'comun', 'cel', '🌟', 'Célula madre', 'Se autorrenueva y puede diferenciarse en otros tipos celulares.'],
  ['ciclo', 'rara', 'cel', '🔄', 'Ciclo celular', 'Ciclinas y quinasas dependientes de ciclina (CDK) lo controlan. Hartwell, Hunt y Nurse, Nobel 2001.'],
  ['autofagia', 'rara', 'cel', '🍽️', 'Autofagia', 'La célula recicla sus propios componentes. Yoshinori Ohsumi la estudió en levadura: Nobel 2016.'],
  ['hela', 'rara', 'cel', '🧬', 'Células HeLa', 'Primera línea celular humana inmortal (1951), obtenida de Henrietta Lacks sin su consentimiento.'],
  // ---------------------------------------------------------------- moléculas
  ['gfp', 'comun', 'mol', '💚', 'GFP', 'Proteína verde fluorescente de la medusa Aequorea victoria. Nobel de Química 2008 (Shimomura, Chalfie y Tsien).'],
  ['rubisco', 'comun', 'mol', '🌬️', 'Rubisco', 'Fija el CO₂ en el ciclo de Calvin. Suele considerarse la proteína más abundante de la Tierra.'],
  ['atp', 'comun', 'mol', '⚡', 'ATP sintasa', 'Fabrica ATP girando como un motor molecular. Boyer y Walker, Nobel de Química 1997.'],
  ['hemoglobina', 'comun', 'mol', '🩸', 'Hemoglobina', 'Cuatro subunidades que transportan O₂. En la anemia falciforme, un Glu se cambia por Val en la β-globina.'],
  ['insulina', 'comun', 'mol', '💉', 'Insulina', 'Primera proteína cuya secuencia de aminoácidos se determinó (Sanger, Nobel 1958).'],
  ['colageno', 'comun', 'mol', '🪢', 'Colágeno', 'Triple hélice de cadenas polipeptídicas; la proteína más abundante de los mamíferos.'],
  ['clorofila', 'comun', 'mol', '🟩', 'Clorofila', 'Un anillo de porfirina con un ion magnesio en el centro capta la luz.'],
  ['arnt', 'comun', 'mol', '🍀', 'ARN de transferencia', 'Forma de trébol en 2D y de L en 3D. Lleva el anticodón y el aminoácido.'],
  ['mensajero', 'comun', 'mol', '📨', 'ARN mensajero', 'En eucariotas lleva una caperuza en 5′ y una cola poli(A) en 3′ que lo protegen.'],
  ['lisozima', 'comun', 'mol', '🔬', 'Lisozima', 'Rompe la pared de las bacterias. Fue la primera enzima con estructura resuelta por rayos X (1965).'],
  ['anticuerpo', 'comun', 'mol', '🛡️', 'Anticuerpo IgG', 'Forma de Y: dos cadenas pesadas y dos ligeras; las puntas reconocen el antígeno.'],
  ['luciferasa', 'comun', 'mol', '✨', 'Luciferasa', 'Produce luz al oxidar la luciferina usando ATP. Muy usada como gen reportero.'],
  ['polii', 'comun', 'mol', '🚂', 'ARN polimerasa II', 'Transcribe los genes que codifican proteínas en eucariotas. Su estructura dio el Nobel 2006 a Roger Kornberg.'],
  ['ribozima', 'rara', 'mol', '🪄', 'Ribozima', 'ARN con actividad catalítica: no todas las enzimas son proteínas. Cech y Altman, Nobel 1989.'],
  ['taq', 'rara', 'mol', '♨️', 'Taq polimerasa', 'ADN polimerasa termoestable de Thermus aquaticus, aislada de fuentes termales de Yellowstone. Hizo práctica la PCR.'],
  ['monoclonal', 'rara', 'mol', '🎯', 'Anticuerpos monoclonales', 'Producidos por hibridomas, la fusión de un linfocito B con una célula de mieloma. Köhler y Milstein, Nobel 1984.'],
  // ---------------------------------------------------------------- técnicas
  ['pcr', 'comun', 'lab', '🔁', 'PCR', 'Amplifica ADN por ciclos de desnaturalización, hibridación y extensión. Kary Mullis, Nobel de Química 1993.'],
  ['qpcr', 'comun', 'lab', '📈', 'PCR cuantitativa', 'Sigue la amplificación en tiempo real con fluorescencia; el ciclo umbral (Ct) indica cuánto molde había.'],
  ['rt', 'comun', 'lab', '↩️', 'Transcriptasa inversa', 'Copia ARN en ADNc. La descubrieron Temin y Baltimore: Nobel 1975.'],
  ['gel', 'comun', 'lab', '🟦', 'Gel de agarosa', 'Separa el ADN por tamaño: con carga negativa, migra hacia el polo positivo.'],
  ['sds', 'comun', 'lab', '📏', 'SDS-PAGE', 'El SDS desnaturaliza las proteínas y les da carga negativa, así que se separan por masa.'],
  ['western', 'comun', 'lab', '🧪', 'Western blot', 'Separa proteínas por electroforesis, las transfiere a una membrana y las detecta con anticuerpos.'],
  ['southern', 'comun', 'lab', '🧭', 'Southern blot', 'Detecta secuencias de ADN con una sonda. Lleva el nombre de su inventor, Edwin Southern (1975).'],
  ['northern', 'comun', 'lab', '❄️', 'Northern blot', 'La misma idea para el ARN. Su nombre es un juego de palabras con el Southern.'],
  ['elisa', 'comun', 'lab', '🟡', 'ELISA', 'Detecta antígenos o anticuerpos con una enzima que genera una señal de color.'],
  ['afinidad', 'comun', 'lab', '🧲', 'Cromatografía de afinidad', 'Una cola de histidinas se une a níquel: así se purifica la proteína recombinante.'],
  ['citometria', 'comun', 'lab', '🚦', 'Citometría de flujo', 'Analiza células una a una al pasar por un láser; el FACS además las separa.'],
  ['transformacion', 'comun', 'lab', '🌡️', 'Transformación bacteriana', 'Células competentes captan plásmidos tras un tratamiento con calcio y un choque térmico.'],
  ['gibson', 'comun', 'lab', '🧩', 'Ensamblaje Gibson', 'Une fragmentos de ADN con extremos solapantes en una sola reacción a temperatura constante (2009).'],
  ['confocal', 'comun', 'lab', '🔭', 'Microscopía confocal', 'Un pinhole elimina la luz fuera de foco y permite cortes ópticos nítidos.'],
  ['ultracentrifuga', 'comun', 'lab', '🌀', 'Ultracentrifugación', 'Separa partículas por su coeficiente de sedimentación, en unidades Svedberg: ribosomas 70S y 80S.'],
  ['fish', 'comun', 'lab', '🎣', 'FISH', 'Sondas fluorescentes que localizan secuencias concretas en cromosomas o células.'],
  ['chip', 'comun', 'lab', '📍', 'ChIP', 'Inmunoprecipitación de cromatina: revela en qué zonas del ADN se une una proteína.'],
  ['mutagenesis', 'rara', 'lab', '🎛️', 'Mutagénesis dirigida', 'Cambiar una base concreta de un gen. Michael Smith compartió el Nobel de 1993 con Mullis.'],
  // ---------------------------------------------------------------- genética
  ['plasmido', 'comun', 'gen', '⭕', 'Plásmido', 'ADN circular extracromosómico que se replica de forma independiente. Base de los vectores de clonación.'],
  ['ecori', 'comun', 'gen', '✂️', 'EcoRI', 'Enzima de restricción que corta en la secuencia palindrómica GAATTC y deja extremos cohesivos.'],
  ['ligasa', 'comun', 'gen', '🔗', 'ADN ligasa', 'Une fragmentos de ADN formando enlaces fosfodiéster. La del fago T4 es un clásico del laboratorio.'],
  ['lac', 'comun', 'gen', '🥛', 'Operón lac', 'Genes de E. coli que se encienden con lactosa. Jacob y Monod, Nobel 1965.'],
  ['codigo', 'comun', 'gen', '🔤', 'Código genético', '64 codones: 61 codifican aminoácidos y 3 son de parada. El primero descifrado fue UUU = fenilalanina (Nirenberg).'],
  ['snp', 'comun', 'gen', '📌', 'SNP', 'Variante de un solo nucleótido: el tipo de variación más frecuente en el genoma.'],
  ['metilacion', 'comun', 'gen', '🏷️', 'Metilación del ADN', 'Marca epigenética en citosinas, sobre todo en dinucleótidos CpG; suele asociarse a silenciamiento.'],
  ['splicing', 'comun', 'gen', '🎞️', 'Splicing', 'Elimina intrones y une exones. Roberts y Sharp descubrieron los genes partidos en 1977: Nobel 1993.'],
  ['arni', 'comun', 'gen', '🔇', 'ARN de interferencia', 'El ARN de doble cadena silencia genes de forma específica. Fire y Mello lo descubrieron en C. elegans: Nobel 2006.'],
  ['hardy', 'comun', 'gen', '⚖️', 'Hardy-Weinberg', 'Sin selección, mutación, migración ni deriva, las frecuencias alélicas se mantienen constantes.'],
  ['talen', 'comun', 'gen', '🦾', 'TALEN', 'Nucleasas con dominios de Xanthomonas en los que cada repetición reconoce una base.'],
  ['crispr', 'rara', 'gen', '🧬', 'CRISPR-Cas9', 'Un sistema inmune bacteriano convertido en editor de genomas. Charpentier y Doudna, Nobel de Química 2020.'],
  ['telomerasa', 'rara', 'gen', '🧢', 'Telomerasa', 'Alarga los telómeros de los cromosomas. Blackburn, Greider y Szostak, Nobel 2009.'],
  ['baseedit', 'rara', 'gen', '✏️', 'Editores de bases', 'Cambian una base por otra sin cortar las dos hebras del ADN (David Liu, 2016).'],
  ['primeedit', 'rara', 'gen', '🖊️', 'Prime editing', 'Escribe pequeños cambios con una Cas9 que corta una sola hebra y una transcriptasa inversa (2019).'],
  ['terapia', 'rara', 'gen', '👁️', 'Terapia génica', 'Luxturna (2017) fue la primera terapia génica in vivo aprobada en EE. UU. para una enfermedad hereditaria de la retina.'],
  ['cart', 'rara', 'gen', '🛡️', 'Células CAR-T', 'Linfocitos T del paciente modificados con un receptor quimérico que reconoce el tumor.'],
  // ---------------------------------------------------------------- vegetal
  ['agro', 'comun', 'veg', '🧫', 'Agrobacterium tumefaciens', 'Transfiere el T-DNA de su plásmido Ti al genoma de la planta: la herramienta clásica para transformar plantas.'],
  ['callo', 'comun', 'veg', '🌿', 'Callo vegetal', 'Masa de células indiferenciadas. Con mucha auxina respecto a citoquinina forma raíces; con poca, brotes (Skoog y Miller).'],
  ['protoplasto', 'comun', 'veg', '🫥', 'Protoplastos', 'Células vegetales sin pared, obtenidas con celulasas y pectinasas.'],
  ['micropropagacion', 'comun', 'veg', '🪴', 'Micropropagación', 'Multiplica plantas in vitro. El cultivo de meristemos permite obtener plantas libres de virus.'],
  ['biolistica', 'comun', 'veg', '🔫', 'Biolística', 'La «pistola génica» dispara micropartículas de oro o tungsteno recubiertas de ADN.'],
  ['floraldip', 'comun', 'veg', '🌸', 'Floral dip', 'Arabidopsis se transforma sumergiendo sus flores en una suspensión de Agrobacterium.'],
  ['haploides', 'comun', 'veg', '🧮', 'Dobles haploides', 'A partir de anteras o microsporas se obtienen líneas homocigotas en una sola generación.'],
  ['auxina', 'comun', 'veg', '📐', 'Auxina', 'Hormona del crecimiento; la principal natural es el ácido indol-3-acético (AIA).'],
  ['citoquinina', 'comun', 'veg', '➗', 'Citoquininas', 'Hormonas vegetales que estimulan la división celular.'],
  ['etileno', 'comun', 'veg', '🍌', 'Etileno', 'Hormona gaseosa que dispara la maduración de los frutos climatéricos, como el plátano.'],
  ['aba', 'comun', 'veg', '🏜️', 'Ácido abscísico', 'Cierra los estomas cuando falta agua.'],
  ['nodulos', 'comun', 'veg', '🫘', 'Nódulos de leguminosas', 'Rhizobium fija el N₂ atmosférico en las raíces gracias a la nitrogenasa.'],
  ['micorrizas', 'comun', 'veg', '🍄', 'Micorrizas', 'Hongos asociados a las raíces de la mayoría de las plantas terrestres; intercambian nutrientes por azúcares.'],
  ['c4', 'comun', 'veg', '🌾', 'Plantas C4', 'El maíz o la caña de azúcar concentran CO₂ alrededor de la Rubisco y limitan la fotorrespiración.'],
  ['bt', 'comun', 'veg', '🐛', 'Maíz Bt', 'Expresa proteínas Cry de Bacillus thuringiensis, tóxicas para algunas larvas de insectos.'],
  ['svalbard', 'comun', 'veg', '🧊', 'Banco de semillas de Svalbard', 'Una cámara excavada en el permafrost noruego guarda copias de seguridad de semillas de todo el mundo (2008).'],
  ['flavrsavr', 'rara', 'veg', '🍅', 'Tomate Flavr Savr', 'Primer alimento transgénico comercializado (1994): maduración retrasada al silenciar la poligalacturonasa.'],
  ['papaya', 'rara', 'veg', '🥭', 'Papaya transgénica', 'Resistente al virus de la mancha anular, ayudó a salvar la producción de papaya de Hawái a finales de los 90.'],
  ['arroz', 'rara', 'veg', '🍚', 'Arroz dorado', 'Arroz modificado para producir β-caroteno (provitamina A) en el endospermo.'],
  ['petunia', 'rara', 'veg', '🌺', 'Petunias blancas', 'Al sobreexpresar un gen del color, salieron flores blancas (1990): la primera pista del silenciamiento génico.'],
  // ---------------------------------------------------------------- ómicas y bioinformática
  ['sanger', 'comun', 'omic', '📜', 'Secuenciación Sanger', 'Usa didesoxinucleótidos que terminan la síntesis de la cadena. Frederick Sanger, 1977.'],
  ['illumina', 'comun', 'omic', '💡', 'Secuenciación por síntesis', 'Lee millones de fragmentos a la vez con nucleótidos fluorescentes de terminación reversible.'],
  ['nanopore', 'comun', 'omic', '🕳️', 'Nanoporos', 'El ADN pasa por un poro diminuto y cada base cambia la corriente eléctrica: lecturas muy largas.'],
  ['rnaseq', 'comun', 'omic', '📊', 'RNA-seq', 'Mide la expresión de todo el transcriptoma secuenciando el ADNc.'],
  ['singlecell', 'comun', 'omic', '🔎', 'Single-cell RNA-seq', 'Mide la expresión célula a célula y descubre tipos celulares ocultos en un tejido.'],
  ['microarray', 'comun', 'omic', '🔲', 'Microarray', 'Miles de sondas en un chip miden a la vez la expresión de muchos genes.'],
  ['masas', 'comun', 'omic', '⚖️', 'Espectrometría de masas', 'Mide la relación masa/carga de iones: la base de la identificación de proteínas en proteómica.'],
  ['2d', 'comun', 'omic', '🗂️', 'Electroforesis 2D', 'Separa proteínas primero por punto isoeléctrico y después por masa.'],
  ['blast', 'comun', 'omic', '🚀', 'BLAST', 'Busca secuencias parecidas por alineamiento local en bases de datos gigantes (1990).'],
  ['alineamiento', 'comun', 'omic', '↔️', 'Alineamiento de secuencias', 'Needleman-Wunsch (1970) alinea de forma global; Smith-Waterman (1981), local.'],
  ['pdb', 'comun', 'omic', '🏛️', 'Protein Data Bank', 'El archivo mundial de estructuras de proteínas, fundado en 1971.'],
  ['uniprot', 'comun', 'omic', '🗃️', 'UniProt', 'Base de datos de secuencias y funciones de proteínas.'],
  ['metagenomica', 'comun', 'omic', '🌊', 'Metagenómica', 'Secuencia el ADN directamente de una muestra ambiental, sin cultivar a los organismos.'],
  ['gwas', 'comun', 'omic', '🏔️', 'GWAS', 'Busca asociaciones entre miles de SNPs de todo el genoma y un rasgo; se representan en un «Manhattan plot».'],
  ['rlang', 'comun', 'omic', '📉', 'R y Bioconductor', 'R, con los paquetes de Bioconductor, es una herramienta estándar para analizar datos ómicos.'],
  ['maldi', 'rara', 'omic', '🎇', 'MALDI', 'Ioniza proteínas sin romperlas. Koichi Tanaka compartió el Nobel de Química 2002 con John Fenn (electrospray).'],
  ['alphafold', 'rara', 'omic', '🧩', 'AlphaFold', 'Predice la estructura 3D de proteínas a partir de su secuencia. Hassabis y Jumper, Nobel de Química 2024, junto a Baker.'],
  ['genoma', 'rara', 'omic', '🗺️', 'Genoma humano', 'Borrador en 2001 y versión «completa» en 2003. La secuencia de extremo a extremo (T2T) llegó en 2022.'],
  // ---------------------------------------------------------------- hitos
  ['recombinante', 'rara', 'hit', '🧷', 'Primer ADN recombinante', 'Cohen y Boyer unieron ADN de distintos orígenes en un plásmido y lo introdujeron en bacterias (1973).'],
  ['asilomar', 'rara', 'hit', '🏖️', 'Conferencia de Asilomar', 'En 1975 los propios científicos pactaron normas de seguridad para el ADN recombinante.'],
  ['plantatransgenica', 'rara', 'hit', '🌱', 'Primeras plantas transgénicas', 'En 1983 varios grupos obtuvieron plantas de tabaco transformadas con Agrobacterium.'],
  ['hepatitisb', 'rara', 'hit', '💉', 'Vacuna recombinante', 'La vacuna de la hepatitis B producida en levadura (1986) fue la primera vacuna recombinante.'],
  ['haemophilus', 'rara', 'hit', '🧾', 'Primer genoma bacteriano', 'Haemophilus influenzae fue el primer organismo de vida libre secuenciado entero (1995).'],
  ['dolly', 'rara', 'hit', '🐑', 'Dolly', 'Primer mamífero clonado a partir de una célula adulta por transferencia nuclear (1996).'],
  ['ips', 'rara', 'hit', '🔮', 'Células iPS', 'Células adultas reprogramadas a pluripotentes con cuatro factores (Oct4, Sox2, Klf4 y c-Myc). Yamanaka, Nobel 2012.'],
  ['sintetica', 'rara', 'hit', '🤖', 'Célula con genoma sintético', 'En 2010 un genoma bacteriano sintetizado químicamente «arrancó» una célula de Mycoplasma.'],
  ['avery', 'rara', 'hit', '🧫', 'El ADN es el gen', 'Avery, MacLeod y McCarty (1944) mostraron que el principio transformante de las bacterias es el ADN.'],
  ['hershey', 'rara', 'hit', '🥤', 'Hershey y Chase', 'En 1952, con fagos marcados y una batidora, confirmaron que el material genético es el ADN y no la proteína.'],
  ['meselson', 'rara', 'hit', '⚗️', 'Meselson y Stahl', 'Con ¹⁵N y centrifugación en gradiente demostraron en 1958 que la replicación es semiconservativa.'],
  // ---------------------------------------------------------------- científicas y científicos
  ['helice', 'legendaria', 'sci', '🌀', 'La doble hélice', 'Watson y Crick (1953) propusieron el modelo apoyándose en la difracción de rayos X de Rosalind Franklin.'],
  ['franklin', 'legendaria', 'sci', '📸', 'Rosalind Franklin', 'Su «Foto 51» fue clave para la doble hélice. Murió en 1958, antes del Nobel de 1962.'],
  ['mendel', 'legendaria', 'sci', '🫛', 'Gregor Mendel', 'Con sus cruces de guisantes formuló las leyes de la herencia, publicadas en 1866.'],
  ['darwin', 'legendaria', 'sci', '🐢', 'Charles Darwin', 'El origen de las especies (1859): la evolución por selección natural.'],
  ['mcclintock', 'legendaria', 'sci', '🌽', 'Barbara McClintock', 'Descubrió los elementos transponibles estudiando el maíz. Nobel de Medicina 1983.'],
  ['cajal', 'legendaria', 'sci', '🧠', 'Santiago Ramón y Cajal', 'Mostró que el sistema nervioso está formado por neuronas individuales. Nobel de Medicina 1906.'],
  ['ochoa', 'legendaria', 'sci', '🇪🇸', 'Severo Ochoa', 'Nobel de Medicina 1959, con Arthur Kornberg, por la síntesis biológica del ARN y del ADN.'],
  ['salas', 'legendaria', 'sci', '👩‍🔬', 'Margarita Salas', 'Descubrió la ADN polimerasa del fago φ29, base de una técnica de amplificación de ADN usada en todo el mundo.'],
  ['mojica', 'legendaria', 'sci', '🧂', 'Francis Mojica', 'En las salinas de Santa Pola encontró las repeticiones CRISPR y propuso que eran un sistema inmune de los microbios.'],
  ['fredsanger', 'legendaria', 'sci', '🏅', 'Frederick Sanger', 'Uno de los pocos con dos Nobel de Química: por secuenciar la insulina (1958) y el ADN (1980).'],
  ['hodgkin', 'legendaria', 'sci', '💎', 'Dorothy Hodgkin', 'Resolvió por rayos X estructuras como la penicilina y la vitamina B12. Nobel de Química 1964.'],
  ['margulis', 'legendaria', 'sci', '🔀', 'Lynn Margulis', 'Defendió en 1967 el origen endosimbiótico de mitocondrias y cloroplastos, muy discutido entonces y hoy aceptado.'],
  ['pasteur', 'legendaria', 'sci', '🍶', 'Louis Pasteur', 'Refutó la generación espontánea con matraces de cuello de cisne y desarrolló la vacuna de la rabia (1885).'],
  ['fleming', 'legendaria', 'sci', '🍞', 'Alexander Fleming', 'En 1928 vio que un moho, Penicillium, inhibía el crecimiento de las bacterias: la penicilina.'],
  ['arnm', 'legendaria', 'sci', '🧪', 'Karikó y Weissman', 'Los nucleósidos modificados evitan que el ARNm dispare la inflamación. Nobel de Medicina 2023.'],
  ['borlaug', 'legendaria', 'sci', '🌾', 'Norman Borlaug', 'Sus trigos semienanos impulsaron la Revolución Verde. Nobel de la Paz 1970.']
];

export const CARDS = RAW.map(([id, r, col, e, name, fact], i) => ({ id, r, col, e, name, fact, no: i + 1 }));
export const CARD = Object.fromEntries(CARDS.map(c => [c.id, c]));

export function emptyRewards() { return { days: {}, cards: {}, exams: {}, subjects: {}, streaks: {}, cols: {}, trades: 0 }; }

/** Pone al día los datos de la v3.3 (un cromo por día) y quita cromos que ya no existen. */
export function normalizeRewards(rw) {
  const out = { ...emptyRewards(), ...(rw || {}) };
  for (const k of ['days', 'streaks', 'exams', 'subjects']) for (const d of Object.keys(out[k])) if (typeof out[k][d] === 'string') out[k][d] = [out[k][d]];
  for (const id of Object.keys(out.cards)) if (!CARD[id]) delete out.cards[id];
  return out;
}

function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = hash(seed) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Un hueco del sobre: la mitad de las veces, uno que ya tienes; si no, cualquiera de esa rareza (también puede ser repetido). */
function drawSlot(rw, rarity, rand, exclude) {
  const pool = CARDS.filter(c => c.r === rarity && !exclude.has(c.id));
  const owned = pool.filter(c => rw.cards[c.id]);
  const from = owned.length && rand() < REPEAT_BIAS ? owned : pool;
  return from[Math.floor(rand() * from.length)];
}

/** Abre un sobre: 4 comunes y un quinto hueco que puede ser raro (25 %) o legendario (3 %).
 *  guarantee: 'rara' | 'legendaria-nueva' para los sobres especiales. */
export function openPack(rw, seed, date, why, { guarantee = null } = {}) {
  const rand = rng(seed), got = new Set(), cards = [];
  const rarities = ['comun', 'comun', 'comun', 'comun'];
  const x = rand();
  rarities.push(guarantee === 'rara' ? 'rara' : x < 0.03 ? 'legendaria' : x < 0.28 ? 'rara' : 'comun');
  if (guarantee === 'legendaria-nueva') {
    const fresh = CARDS.filter(c => c.r === 'legendaria' && !rw.cards[c.id]);
    const pool = fresh.length ? fresh : CARDS.filter(c => c.r === 'legendaria');
    rarities[4] = pool[Math.floor(rand() * pool.length)].id;     // hueco fijado
  }
  for (const r of rarities) {
    const c = CARD[r] || drawSlot(rw, r, rand, got);
    got.add(c.id);
    const cur = rw.cards[c.id];
    if (cur) cur.n = (cur.n || 1) + 1; else rw.cards[c.id] = { date, why, n: 1 };
    cards.push({ card: c, dup: !!cur, n: rw.cards[c.id].n });
  }
  return cards;
}

export const dupCount = (rw, rarity = null) => Object.entries(rw.cards).reduce((t, [id, v]) => t + (!rarity || CARD[id]?.r === rarity ? Math.max(0, (v.n || 1) - 1) : 0), 0);

/** Cambiar repetidos (de cualquier rareza) por un cromo que no tienes. */
export function canTrade(rw, rarity) {
  return dupCount(rw) >= TRADE[rarity] && CARDS.some(c => c.r === rarity && !rw.cards[c.id]);
}
export function trade(rw, rarity, date) {
  if (!canTrade(rw, rarity)) return null;
  let left = TRADE[rarity];
  const dups = Object.entries(rw.cards).filter(([, v]) => v.n > 1).sort((a, b) => (CARD[a[0]].r === 'comun' ? 0 : 1) - (CARD[b[0]].r === 'comun' ? 0 : 1) || b[1].n - a[1].n);
  while (left > 0) for (const [, v] of dups) { if (left > 0 && v.n > 1) { v.n--; left--; } }
  rw.trades = (rw.trades || 0) + 1;
  const pool = CARDS.filter(c => c.r === rarity && !rw.cards[c.id]);
  const c = pool[Math.floor(rng('cambio' + date + rw.trades)() * pool.length)];
  rw.cards[c.id] = { date, why: 'trade', n: 1 };
  return c;
}

/** ¿Está el día completo? Al menos una tarea o sesión hecha, ninguna saltada y nada pendiente ese día. */
export function dayComplete(log, pendingTasks, date) {
  const logs = log.filter(l => l.date === date);
  if (!logs.some(l => l.status !== 'skipped' && (l.minutes || 0) > 0)) return false;
  if (logs.some(l => l.status === 'skipped')) return false;
  return pendingTasks === 0;
}

export function streakOf(rw, today, addDays) {
  let n = 0, d = today;
  while (rw.days[d]) { n++; d = addDays(d, -1); }
  return n;
}

const ids = cards => cards.map(x => x.card.id);

/**
 * Revisa qué se ha ganado. Modifica `rw` y devuelve la lista de sobres nuevos.
 * ctx: { today, log, pendingToday, addDays, exams: [{id, subject, target, grade, reward}], subjects: [{id, name, reached, grade, target, reward}] }
 */
export function checkRewards(rw, ctx) {
  const out = [];
  const { today } = ctx;
  if (!rw.days[today] && dayComplete(ctx.log, ctx.pendingToday, today)) {
    const st = streakOf(rw, ctx.addDays(today, -1), ctx.addDays) + 1;
    const cards = openPack(rw, 'dia' + today, today, 'day');
    rw.days[today] = ids(cards);
    out.push({ kind: 'day', cards, streak: st });
    if (st % 7 === 0 && !rw.streaks[today]) {
      const c2 = openPack(rw, 'racha' + today, today, 'streak', { guarantee: 'rara' });
      rw.streaks[today] = ids(c2);
      out.push({ kind: 'streak', cards: c2, streak: st });
    }
  }
  for (const e of ctx.exams || []) {
    if (rw.exams[e.id] || e.grade == null || e.target == null || e.grade < e.target - 1e-9) continue;
    const cards = openPack(rw, 'examen' + e.id, today, 'exam', { guarantee: 'legendaria-nueva' });
    rw.exams[e.id] = ids(cards);
    out.push({ kind: 'exam', cards, label: e.subject, grade: e.grade, target: e.target, reward: e.reward || '' });
  }
  for (const s of ctx.subjects || []) {
    if (rw.subjects[s.id] || !s.reached) continue;
    const cards = openPack(rw, 'asig' + s.id, today, 'subject', { guarantee: 'legendaria-nueva' });
    rw.subjects[s.id] = ids(cards);
    out.push({ kind: 'subject', cards, label: s.name, grade: s.grade, target: s.target, reward: s.reward || '' });
  }
  // colección completa → sobre de regalo (puede encadenar otra)
  for (let guard = 0; guard < COLLECTIONS.length; guard++) {
    const done = COLLECTIONS.find(([k]) => !rw.cols[k] && CARDS.filter(c => c.col === k).every(c => rw.cards[c.id]));
    if (!done) break;
    rw.cols[done[0]] = today;
    out.push({ kind: 'collection', label: done[1], cards: openPack(rw, 'col' + done[0] + today, today, 'collection') });
  }
  return out;
}
