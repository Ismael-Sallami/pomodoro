# Pomodoro a tu medida

Temporizador pomodoro con tiempos modificables, recomendaciones según la tarea y hora de fin. Gratis, sin registro y sin publicidad.

**Web:** https://ismael-sallami.github.io/pomodoro/

## Qué hace

- **Tiempos a tu gusto:** concentración, descanso, descanso largo, cada cuántos bloques y cuántos bloques. Con el reloj en marcha puedes sumar o quitar minutos.
- **Recomendaciones:** cinco ritmos según lo que vayas a hacer. Al acabar un bloque te pregunta qué tal y ajusta los siguientes en 5 minutos.
- **Hora de fin:** dibuja la sesión con sus horas. Di cuánto tiempo tienes, o a qué hora quieres acabar, y calcula los bloques que caben.
- **Aviso que no se escapa:** en el último minuto, una mecha roja recorre el borde de la pantalla. Al acabar salta una alerta a pantalla completa con sonido, vibración y notificación, y cuenta el tiempo que llevas de más. Desde ahí sigues, pides 5 minutos más o la cierras.
- **Ventana flotante:** el reloj queda por encima de los apuntes (Chrome y Edge de escritorio).
- **Sonidos:** seis avisos para elegir y cinco fondos para concentrarse (lluvia, olas, ruido marrón, chimenea y tictac), con su volumen. Se generan en el navegador, sin archivos de audio.
- **Historial:** los bloques de hoy con su tarea y el total de los últimos 7 días.

Se puede instalar como aplicación y funciona sin conexión. Los tiempos y el historial se guardan solo en tu navegador.

En el móvil, con la pantalla bloqueada el sistema puede parar la página. La cuenta sigue siendo correcta al volver, pero el aviso puede no sonar a su hora.

## Desarrollo

Web estática, sin dependencias ni compilación. El cálculo de la sesión está en `site/core.js` y la interfaz, en `site/app.js`.

```bash
python3 -m http.server 8000 -d site   # abrir http://localhost:8000
node --test tests/*.mjs
```

Al llegar un cambio a `main`, GitHub Actions pasa las pruebas y publica la web.

## Licencia

[MIT](LICENSE)
