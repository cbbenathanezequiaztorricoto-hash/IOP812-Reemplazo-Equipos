# Si descarga el repositorio en zip
Para poder correr el proyecto en local ejecute esto abriendo la carpeta donde extrajo la carpeta
IOP812_Reemplazo_Equipos del zip:
```python
  py -m http.server 8000 --directory "C:\Users\HP\Desktop\SobreLaMarcha\IOP81_REEMPLAZO\frontend"
```
NOTA: Recuerde que puede abrir una terminal en el explorador de archivos, escribiendo la barra de direcciones en la ubicación de la carpeta requerida la palabra "powershell"
# Añadidos
El proyecto cuenta con los archivos de Dockerfile y nginx.conf para el despliegue en un contenedor docker dentro una máquina virtual servidor con Proxmox y publicar dicho proyecto en cloudflared túnel para tener acceso a el mediante un link
