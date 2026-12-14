# SIMRA - Módulo de Monitoreo Académico

## 1. Descripción

El módulo de monitoreo académico permite gestionar y
supervisar la elaboración, asignación, implementación
y despliegue de recursos académicos.

Comparte las entidades institucionales del módulo
económico sin duplicar cursos, docentes, facultades,
escuelas profesionales ni semestres.

El desarrollo y las validaciones de esta etapa se
realizaron exclusivamente en SIMRA-TEST.

## 2. Tecnologías

- Astro.
- TypeScript.
- PostgreSQL.
- Supabase.
- Tailwind CSS.
- ExcelJS.
- Git.
- Vercel.

## 3. Funcionalidades implementadas

### 3.1. Configuración académica

- Empresas de recursos.
- Tipos de recursos.
- Estados académicos.
- Diseñadores instruccionales.
- Diseñadores.
- Responsables TI.
- Programas curriculares LMS.
- Planificaciones base LMS.
- Ciclos LMS.

### 3.2. Monitoreo por curso

- Filtros académicos.
- Información general.
- Gestión de unidades.
- Gestión de sesiones.
- Gestión de recursos.
- Asignación de diseñadores.
- Condición laboral y horario.
- Asignación de responsables TI.
- Control de implementación.
- Información y observaciones LMS.

### 3.3. Monitoreo matricial

- Consulta paginada.
- Distribución dinámica de sesiones.
- Selección de unidades y sesiones.
- Modo compacto y detallado.
- Edición directa de celdas.
- Selectores de catálogos oficiales.
- Gestión de borradores de observaciones.
- Control de conflictos de actualización.
- Sincronización entre vistas.
- Sincronización entre pestañas.
- Indicadores de avance.
- Redimensionamiento de columnas.
- Ocultamiento y restauración de columnas.
- Persistencia local de preferencias visuales.
- Exportación a Excel.

## 4. Rutas principales

- /monitoreo/configuracion
- /monitoreo/cursos
- /monitoreo/matricial

## 5. Migraciones de base de datos

### Migración 051

Implementa la estructura del monitoreo académico.

Tablas principales:

- monitoreo_cursos
- monitoreo_unidades
- monitoreo_sesiones
- monitoreo_despliegues
- monitoreo_lms

Amplía la estructura de recursos_curso para su
integración con el monitoreo académico.

Incluye restricciones, operaciones transaccionales,
triggers y controles de integridad.

### Migración 052

Archivo:

052_catalogos_lms_monitoreo.sql

Crea los catálogos oficiales:

- programas_curriculares
- planificaciones_base
- ciclos_lms

Carga inicial:

- 33 programas curriculares.
- 61 planificaciones base.
- 10 ciclos LMS.

Incluye restricciones de unicidad, orden,
activación, protección contra eliminación física,
control de versiones y seguridad RLS.

### Migración 053

Archivo:

053_integridad_catalogos_lms.sql

Valida las nuevas selecciones LMS contra los
catálogos oficiales activos.

Conserva valores históricos cuando no son
modificados y permite campos nulos.

No modifica las observaciones existentes.

### Orden de aplicación

051 -> 052 -> 053

Las migraciones fueron ejecutadas y validadas
en SIMRA-TEST según la confirmación del responsable
del proyecto.

No se deben ejecutar nuevamente sobre un entorno
donde ya se encuentran aplicadas.

## 6. Reglas de negocio

- Las sesiones de evaluación no requieren recursos.
- Los recursos se relacionan con sesiones y unidades.
- El diseñador se asigna individualmente por recurso.
- El responsable TI se asigna por sesión.
- La implementación respeta los estados y las
  validaciones académicas existentes.
- Las referencias institucionales no se duplican.
- Las observaciones son independientes de los
  campos provenientes de catálogos.
- Los registros históricos deben conservarse.

El módulo de monitoreo no genera automáticamente
costos, pagos ni desembolsos del módulo económico.

## 7. Sincronización y control de cambios

La interfaz incorpora mecanismos de sincronización
entre vistas y pestañas, recuperación periódica
de información y gestión de conflictos.

Las observaciones pendientes de guardar permanecen
como borradores durante la edición.

Las preferencias visuales se conservan localmente
en el navegador.

## 8. Exportación a Excel

La exportación utiliza ExcelJS y recupera todos los
cursos correspondientes a los filtros seleccionados.

Respeta:

- Unidades y sesiones seleccionadas.
- Columnas visibles.
- Modo compacto o detallado.
- Visibilidad de información LMS.
- Agrupaciones de celdas.
- Colores de estados.
- Anchos aproximados de columnas.

Exporta información oficial guardada en la base
de datos y no borradores pendientes de edición.

La recuperación paginada no constituye una única
lectura transaccional de toda la base de datos.

Se establece un límite preventivo de 250000 celdas
estimadas para la exportación desde el navegador.

## 9. Seguridad y acceso a datos

La aplicación mantiene las operaciones de base de
datos a través del servidor.

Los catálogos LMS cuentan con políticas RLS que
bloquean el acceso directo de clientes anon y
authenticated.

Las credenciales privilegiadas deben permanecer
exclusivamente en el entorno del servidor.

La existencia de RLS no sustituye la autenticación
ni la autorización de usuarios en la aplicación.

Una eventual implementación institucional requiere
una revisión integral de seguridad y permisos.

## 10. Entorno de desarrollo y validación

Ejecutar el servidor de pruebas:

npm run dev:test

Dirección:

http://localhost:4322

Verificación estática:

npx astro check

Las pruebas funcionales del monitoreo por curso
y del monitoreo matricial fueron confirmadas por
el responsable del proyecto en SIMRA-TEST.

## 11. Alcance y limitaciones

SIMRA utiliza actualmente los planes gratuitos de
Vercel y Supabase.

La importación masiva desde Excel queda postergada
y no forma parte del alcance actual.

Una eventual implementación institucional deberá
ser evaluada por el equipo de DTI de la Universidad,
incluyendo:

- Infraestructura institucional.
- Seguridad y autenticación.
- Administración de usuarios y permisos.
- Escalabilidad.
- Auditoría.
- Copias de seguridad.
- Recuperación ante incidentes.
- Mantenimiento y soporte.

## 12. Control de despliegue

El traslado de cambios desde SIMRA-TEST hacia
SIMRA-PROD requiere autorización previa.

No se deben ejecutar migraciones, publicar cambios
ni modificar los datos del entorno de producción
sin la autorización correspondiente.
