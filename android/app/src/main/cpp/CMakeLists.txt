cmake_minimum_required(VERSION 3.22)
project(budget CXX)

set(NODE_DIR ${CMAKE_SOURCE_DIR}/libnode)
add_library(node SHARED IMPORTED)
set_target_properties(node PROPERTIES IMPORTED_LOCATION ${NODE_DIR}/bin/${ANDROID_ABI}/libnode.so)

add_library(budget SHARED budget.cpp)
target_compile_features(budget PRIVATE cxx_std_17)
target_include_directories(budget PRIVATE ${NODE_DIR}/include/node)
target_link_libraries(budget node)
