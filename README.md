# Si descarga el repositorio en zip
Para poder correr el correr el proyecto en local ejecute:
py -m http.server 8000 --directory "C:\Users\HP\Desktop\SobreLaMarcha\IOP81_REEMPLAZO\frontend"

# Añadidos
El proyecto cuenta con los archivos de Dockerfile y nginx.conf para el despliegue en un contenedor docker dentro una máquina virtual
servidor con Proxmox y publicar dicho proyecto en cloudflared túnel para tener acceso a el mediante un link
