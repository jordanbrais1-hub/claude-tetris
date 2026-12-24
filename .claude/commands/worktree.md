---
description: Crea un worktree aislado en .trees/ y ejecuta en él las instrucciones dadas
argument-hint: <instrucciones a ejecutar en el worktree>
---

Requerimiento:

$ARGUMENTS

Si el requerimiento está vacío, pregunta qué se debe hacer y no crees nada todavía.

## 1. Crear el worktree

1. Elige un nombre corto en kebab-case que describa el requerimiento (2 a 4 palabras, sin acentos ni espacios; p. ej. `pause-menu`, `fix-hold-panel`).
2. Comprueba con `git worktree list` y `git branch --list` que el nombre no esté en uso. Si lo está, elige otro; no reutilices ni borres un worktree o rama existente.
3. Desde la raíz del repositorio principal, ejecuta:

   ```bash
   git worktree add .trees/[nombre]
   ```

   Esto crea la rama `[nombre]` a partir del HEAD actual. Los cambios sin commit del directorio principal no se copian: si los hay y el requerimiento depende de ellos, avisa antes de continuar.

## 2. Ejecutar el requerimiento dentro del worktree

Empieza a ejecutarlo en cuanto el worktree exista, de forma independiente y aislada del código principal:

- Lee, crea y edita archivos **solo** dentro de `.trees/[nombre]/`, usando su ruta absoluta.
- Ejecuta los comandos (git, node, servidor local) sobre ese directorio. Para un servidor, usa un puerto libre distinto de 8000.
- No modifiques archivos del directorio principal ni de otros worktrees, ni cambies su rama.
- Sigue el `CLAUDE.md` del proyecto y verifica los cambios dentro del worktree.
- No hagas commit, merge, push ni elimines el worktree salvo que se pida.

## 3. Informar

Al terminar, indica el nombre y la ruta del worktree, la rama, qué se hizo, cómo se verificó y cómo probarlo.
