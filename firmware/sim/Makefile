# Host build of the firmware core: tests, screenshots, interactive simulator.
CXX ?= g++
CXXFLAGS = -std=c++11 -Wall -Wextra -Werror -O1 -I../core -I. -Itests -DFIXTURE_DIR=\"fixtures\"

CORE = $(wildcard ../core/*.cpp)
HDRS = $(wildcard ../core/*.h) $(wildcard *.h) $(wildcard tests/*.h)
LIB = $(filter-out scenarios.cpp interactive.cpp,$(wildcard *.cpp))
TESTS = $(wildcard tests/*.cpp)

.PHONY: test clean screenshots play
test: build/tests
	./build/tests

build/tests: $(CORE) $(LIB) $(TESTS) $(HDRS)
	@mkdir -p build
	$(CXX) $(CXXFLAGS) $(CORE) $(LIB) $(TESTS) -o $@

clean:
	rm -rf build

SCREEN_DIR = ../docs/screens

build/scenarios: $(CORE) $(LIB) scenarios.cpp $(HDRS)
	@mkdir -p build
	$(CXX) $(CXXFLAGS) $(CORE) $(LIB) scenarios.cpp -o $@

screenshots: build/scenarios
	@mkdir -p $(SCREEN_DIR)
	./build/scenarios $(SCREEN_DIR)

build/play: $(CORE) $(LIB) interactive.cpp $(HDRS)
	@mkdir -p build
	$(CXX) $(CXXFLAGS) $(CORE) $(LIB) interactive.cpp -o $@

play: build/play
	./build/play
