# SIMRA

Sistema de Monitoreo y Remuneraciones Académicas.

## Versión

0.1.3 - Desarrollo inicial.

## Objetivo

Gestionar los procesos económicos relacionados con
la creación de contenidos académicos, remuneraciones
docentes, asesores, diseñadores y presupuestos
semestrales.

## Tecnologías

- Astro
- TypeScript
- Tailwind CSS
- Node.js
- Supabase
- PostgreSQL
- Git y GitHub

## Instalación

1. Clonar el repositorio.
2. Ejecutar npm install.
3. Crear el archivo .env a partir de .env.example.
4. Configurar las credenciales de Supabase.
5. Ejecutar npm run dev.

## Variables de entorno

- SUPABASE_URL
- SUPABASE_SECRET_KEY

Las credenciales son privadas y no deben publicarse
en GitHub.

## Base de datos

- 26 tablas institucionales y económicas.
- Tarifarios configurables.
- Seguridad RLS.
- Control de remuneraciones.
- Historial de desembolsos.
- Validación de pagos parciales.
- Protección contra desembolsos excesivos.
- Vista financiera v_control_pagos.

## Reglas económicas

- No existen bonificaciones docentes.
- Pago docente: importe por trabajos realizados.
- Pago realizado: desembolsos efectuados.
- Pago pendiente: pago docente menos pago realizado.
- Saldo a favor: costo real del curso menos pago docente.
- El estado administrativo es independiente del desembolso.

## Fases del proyecto

- Fase 1: Base de datos.
- Fase 2: Formularios funcionales.
- Fase 3: Cálculos económicos.
- Fase 4: Reportes económicos y Excel.
- Fase 5: Pruebas y despliegue.
- Fase 6: Dashboard.

## Seguridad

Aplicación en desarrollo local.
No publicar sin implementar autorización del servidor.

## Documentación

Consultar la carpeta docs.

## Migraciones y pruebas

Consultar las carpetas supabase/migrations
y supabase/tests.

Las migraciones se aplicaron manualmente mediante
el SQL Editor de Supabase.
