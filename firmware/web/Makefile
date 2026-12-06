# WebAssembly build of the firmware core for the website (Emscripten).
EMCC ?= emcc
FLAGS = -O2 -std=c++11 -Wall -Wextra -Werror -I../core -I../sim
LINK = -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web -sDYNAMIC_EXECUTION=0 -sALLOW_MEMORY_GROWTH=1 \
       -sEXPORTED_FUNCTIONS=_mc_reset,_mc_tick,_mc_pixels,_mc_text -sEXPORTED_RUNTIME_METHODS=UTF8ToString

SRC = wasm_api.cpp $(wildcard ../core/*.cpp) ../sim/oled.cpp ../sim/png.cpp
HDRS = $(wildcard ../core/*.h) $(wildcard ../sim/*.h)

.PHONY: all test clean
all: build/device.mjs

build/device.mjs: $(SRC) $(HDRS)
	@mkdir -p build
	$(EMCC) $(FLAGS) $(SRC) $(LINK) -o $@

test: build/device.mjs
	node --test "test/*.test.mjs"

clean:
	rm -rf build
