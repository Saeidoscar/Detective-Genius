package com.detectivegenius.networking.server

/**
 * Minimal, strict JSON for the LAN protocol.
 *
 * The repository has no serialization dependency on purpose: the engine is pure
 * Kotlin with no libraries. Hand-writing a protocol is a risk, so the rules here
 * are narrow and tested:
 *
 *  - parsing is strict (no trailing commas, no comments, no single quotes, a
 *    depth cap, and a cap on input size enforced by the HTTP layer's 1 MB body
 *    limit), and anything malformed throws [MiniJsonException];
 *  - writing escapes every control character, so a nickname cannot break the
 *    envelope it travels in;
 *  - the gateway serializes views field by field, so this file never decides
 *    what is public: it only moves bytes.
 */
class MiniJsonException(message: String) : Exception(message)

object MiniJson {

    const val MAX_DEPTH = 32

    // ------------------------------------------------------------------ write

    fun write(value: Any?): String = StringBuilder().also { writeInto(it, value) }.toString()

    private fun writeInto(out: StringBuilder, value: Any?) {
        when (value) {
            null -> out.append("null")
            is String -> writeString(out, value)
            is Boolean -> out.append(if (value) "true" else "false")
            is Int, is Long, is Short, is Byte -> out.append(value.toString())
            is Double -> out.append(if (value.isFinite()) value.toString() else "null")
            is Float -> out.append(if (value.isFinite()) value.toString() else "null")
            is Map<*, *> -> {
                out.append('{')
                var first = true
                for ((k, v) in value) {
                    if (!first) out.append(',')
                    first = false
                    writeString(out, k.toString())
                    out.append(':')
                    writeInto(out, v)
                }
                out.append('}')
            }
            is Iterable<*> -> {
                out.append('[')
                var first = true
                for (item in value) {
                    if (!first) out.append(',')
                    first = false
                    writeInto(out, item)
                }
                out.append(']')
            }
            is Array<*> -> writeInto(out, value.toList())
            else -> writeString(out, value.toString())
        }
    }

    private fun writeString(out: StringBuilder, text: String) {
        out.append('"')
        for (ch in text) {
            when (ch) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                '\b' -> out.append("\\b")
                '\u000C' -> out.append("\\f")
                else -> if (ch < ' ') {
                    out.append("\\u")
                    out.append(ch.code.toString(16).padStart(4, '0'))
                } else {
                    out.append(ch)
                }
            }
        }
        out.append('"')
    }

    // ------------------------------------------------------------------ parse

    /** Parses [text] into Map/List/String/Double/Boolean/null. Throws on anything else. */
    fun parse(text: String): Any? {
        val parser = Parser(text)
        val value = parser.parseValue(0)
        parser.expectEnd()
        return value
    }

    /** Parses and insists the result is an object. */
    fun parseObject(text: String): Map<String, Any?> {
        val value = parse(text)
        if (value !is Map<*, *>) throw MiniJsonException("expected a JSON object")
        @Suppress("UNCHECKED_CAST")
        return value as Map<String, Any?>
    }

    private class Parser(private val text: String) {
        private var index = 0

        fun parseValue(depth: Int): Any? {
            if (depth > MAX_DEPTH) throw MiniJsonException("nesting too deep")
            skipWhitespace()
            if (index >= text.length) throw MiniJsonException("unexpected end of input")
            return when (val ch = text[index]) {
                '{' -> parseObject(depth)
                '[' -> parseArray(depth)
                '"' -> parseString()
                't' -> literal("true", true)
                'f' -> literal("false", false)
                'n' -> literal("null", null)
                else -> if (ch == '-' || ch in '0'..'9') parseNumber() else throw MiniJsonException("unexpected character '$ch'")
            }
        }

        fun expectEnd() {
            skipWhitespace()
            if (index != text.length) throw MiniJsonException("trailing content after JSON value")
        }

        private fun parseObject(depth: Int): Map<String, Any?> {
            expect('{')
            val map = LinkedHashMap<String, Any?>()
            skipWhitespace()
            if (peek() == '}') { index++; return map }
            while (true) {
                skipWhitespace()
                if (peek() != '"') throw MiniJsonException("object keys must be strings")
                val key = parseString()
                skipWhitespace()
                expect(':')
                map[key] = parseValue(depth + 1)
                skipWhitespace()
                when (peek()) {
                    ',' -> { index++; continue }
                    '}' -> { index++; return map }
                    else -> throw MiniJsonException("expected ',' or '}' in object")
                }
            }
        }

        private fun parseArray(depth: Int): List<Any?> {
            expect('[')
            val list = ArrayList<Any?>()
            skipWhitespace()
            if (peek() == ']') { index++; return list }
            while (true) {
                list.add(parseValue(depth + 1))
                skipWhitespace()
                when (peek()) {
                    ',' -> { index++; continue }
                    ']' -> { index++; return list }
                    else -> throw MiniJsonException("expected ',' or ']' in array")
                }
            }
        }

        private fun parseString(): String {
            expect('"')
            val out = StringBuilder()
            while (true) {
                if (index >= text.length) throw MiniJsonException("unterminated string")
                val ch = text[index++]
                when (ch) {
                    '"' -> return out.toString()
                    '\\' -> {
                        if (index >= text.length) throw MiniJsonException("unterminated escape")
                        when (val esc = text[index++]) {
                            '"' -> out.append('"')
                            '\\' -> out.append('\\')
                            '/' -> out.append('/')
                            'b' -> out.append('\b')
                            'f' -> out.append('\u000C')
                            'n' -> out.append('\n')
                            'r' -> out.append('\r')
                            't' -> out.append('\t')
                            'u' -> {
                                if (index + 4 > text.length) throw MiniJsonException("truncated \\u escape")
                                val hex = text.substring(index, index + 4)
                                val code = hex.toIntOrNull(16) ?: throw MiniJsonException("bad \\u escape")
                                out.append(code.toChar())
                                index += 4
                            }
                            else -> throw MiniJsonException("bad escape '\\$esc'")
                        }
                    }
                    else -> {
                        if (ch < ' ') throw MiniJsonException("raw control character in string")
                        out.append(ch)
                    }
                }
            }
        }

        private fun parseNumber(): Double {
            val start = index
            if (peek() == '-') index++
            while (index < text.length && (text[index].isDigit() || text[index] in ".eE+-")) index++
            val slice = text.substring(start, index)
            return slice.toDoubleOrNull() ?: throw MiniJsonException("bad number '$slice'")
        }

        private fun literal(word: String, value: Any?): Any? {
            if (!text.startsWith(word, index)) throw MiniJsonException("bad literal")
            index += word.length
            return value
        }

        private fun expect(ch: Char) {
            skipWhitespace()
            if (index >= text.length || text[index] != ch) throw MiniJsonException("expected '$ch'")
            index++
        }

        private fun peek(): Char? = if (index < text.length) text[index] else null

        private fun skipWhitespace() {
            while (index < text.length && text[index] in " \t\r\n") index++
        }
    }
}
