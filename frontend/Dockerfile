FROM node:latest

WORKDIR /app

COPY . .

RUN chmod +x entrypoint.sh

EXPOSE 3000

#ENV NEXT_PUBLIC_BACKEND_URL=http://api.localhost

ENTRYPOINT [ "sh", "entrypoint.sh" ]