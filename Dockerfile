FROM nginx:stable-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/
COPY admin /usr/share/nginx/html/admin
COPY assets /usr/share/nginx/html/assets
COPY js /usr/share/nginx/html/js
