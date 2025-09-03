FROM python:3.10
WORKDIR /app
COPY . /app/
COPY ./entrypoint.sh .
COPY ./requirements.txt .
RUN chmod +x entrypoint.sh

EXPOSE 8000

ENTRYPOINT [ "sh", "entrypoint.sh" ]