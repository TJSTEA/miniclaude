# Host build of the firmware core: tests, screenshots, interactive simulator.
CXX ?= g++
CXXFLAGS = -std=c++11 -Wall -Wextra -Werror -O1 -I../core -I. -Itests -DFIXTURE_DIR=\"fixtures\"

CORE = $(wildcard ../core/*.cpp)
HDRS = $(wildcard ../core/*.h) $(wildcard *.h) $(wildcard tests/*.h)
LIB = $(filter-out scenarios.cpp interactive.cpp,$(wildcard *.cpp))
TESTS = $(wildcard tests/*.cpp)

.PHONY: test clean
test: build/tests
	./build/tests

build/tests: $(CORE) $(LIB) $(TESTS) $(HDRS)
	@mkdir -p build
	$(CXX) $(CXXFLAGS) $(CORE) $(LIB) $(TESTS) -o $@

clean:
	rm -rf build
