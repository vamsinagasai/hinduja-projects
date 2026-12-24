# Small image for a small server. Build it from this folder: docker build -t seva-desk .
FROM eclipse-temurin:21-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -B -q dependency:go-offline
COPY src src
RUN ./mvnw -B -q package -DskipTests && java -Djarmode=tools -jar target/seva-desk-*.jar extract --destination app

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /build/app/ ./
RUN mv seva-desk-*.jar seva-desk.jar && useradd --system seva && mkdir data && chown -R seva /app
USER seva
# One practice start, on a database in memory, records the classes that get loaded. Later starts
# read them from this archive, which matters on a slow, free server.
RUN java -XX:ArchiveClassesAtExit=app.jsa -XX:+UseSerialGC -Dspring.context.exit=onRefresh -jar seva-desk.jar --spring.datasource.url=jdbc:h2:mem:practice
ENV SERVER_ADDRESS=0.0.0.0 SERVER_FORWARD_HEADERS_STRATEGY=native SERVER_SERVLET_SESSION_COOKIE_SECURE=true
EXPOSE 8805
CMD ["sh", "-c", "exec java -XX:SharedArchiveFile=app.jsa -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Xmx220m -Xss512k -XX:MaxMetaspaceSize=160m -jar seva-desk.jar --server.port=${PORT:-8805}"]
