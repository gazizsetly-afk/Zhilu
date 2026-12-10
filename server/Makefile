CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -pthread

zhilu-server: main.cpp json.hpp ../cpp/zhilu_model.cpp ../cpp/zhilu_model.hpp
	$(CXX) $(CXXFLAGS) main.cpp ../cpp/zhilu_model.cpp -o $@

run: zhilu-server
	./zhilu-server --port 8080 --root .. --data data

clean:
	rm -f zhilu-server

.PHONY: run clean
