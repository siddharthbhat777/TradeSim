FROM bellsoft/hardened-liberica-runtime-container:jre-25-nonroot-musl

WORKDIR /app

COPY target/tradesim.jar tradesim.jar

EXPOSE 8080

ENTRYPOINT ["java", "-jar", "tradesim.jar"]