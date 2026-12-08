# 先生キャリアコーチ（senseicoach.nijin.co.jp）。site/ の中身を nginx で配るだけ。
FROM nginx:1.27-alpine
RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx/redirects.conf /etc/nginx/conf.d/redirects.inc
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
RUN nginx -t
EXPOSE 8080
