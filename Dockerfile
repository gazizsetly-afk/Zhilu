# ZHILU: C++-сервер (сайт + API). Подходит для Render / Fly.io / Railway / VPS.
FROM gcc:14 AS build
WORKDIR /src
COPY cpp ./cpp
COPY server ./server
RUN make -C server && g++ -std=c++17 cpp/test_model.cpp cpp/zhilu_model.cpp -o /tmp/t && /tmp/t

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=build /src/server/zhilu-server /app/zhilu-server
COPY . /app/site
RUN rm -rf /app/site/server /app/site/supabase /app/site/scripts /app/site/.git* && mkdir -p /app/data
ENV PORT=8080
EXPOSE 8080
CMD ["/app/zhilu-server", "--root", "/app/site", "--data", "/app/data"]
