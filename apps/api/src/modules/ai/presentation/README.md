# ai/presentation

Este módulo no expone superficie HTTP propia: su API pública son el puerto
`AIProvider` (domain) y el `AgentRunner` (application), consumidos por el
módulo `conversations`. Si algún día se necesita un endpoint de administración
de IA (p. ej. cambiar de modelo en caliente), vivirá aquí.
