//region block: polyfills
((() => {
  if (typeof Math.imul === 'undefined') {
    Math.imul = function imul(a, b) {
      return (a & 4.29490176E9) * (b & 65535) + (a & 65535) * (b | 0) | 0;
    };
  }
})());
((() => {
  if (typeof ArrayBuffer.isView === 'undefined') {
    ArrayBuffer.isView = function (a) {
      return a != null && a.__proto__ != null && a.__proto__.__proto__ === Int8Array.prototype.__proto__;
    };
  }
})());
((() => {
  if (typeof Array.prototype.fill === 'undefined') {
    // Polyfill from https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/fill#Polyfill
    Object.defineProperty(Array.prototype, 'fill', {value: function (value) {
      // Steps 1-2.
      if (this == null) {
        throw new TypeError('this is null or not defined');
      }
      var O = Object(this); // Steps 3-5.
      var len = O.length >>> 0; // Steps 6-7.
      var start = arguments[1];
      var relativeStart = start >> 0; // Step 8.
      var k = relativeStart < 0 ? Math.max(len + relativeStart, 0) : Math.min(relativeStart, len); // Steps 9-10.
      var end = arguments[2];
      var relativeEnd = end === undefined ? len : end >> 0; // Step 11.
      var finalValue = relativeEnd < 0 ? Math.max(len + relativeEnd, 0) : Math.min(relativeEnd, len); // Step 12.
      while (k < finalValue) {
        O[k] = value;
        k++;
      }
      ; // Step 13.
      return O;
    }});
  }
  [Int8Array, Int16Array, Uint16Array, Int32Array, Float32Array, Float64Array].forEach(function (TypedArray) {
    if (typeof TypedArray.prototype.fill === 'undefined') {
      Object.defineProperty(TypedArray.prototype, 'fill', {value: Array.prototype.fill});
    }
  });
})());
((() => {
  if (typeof Math.clz32 === 'undefined') {
    Math.clz32 = function (log, LN2) {
      return function (x) {
        var asUint = x >>> 0;
        if (asUint === 0) {
          return 32;
        }
        return 31 - (log(asUint) / LN2 | 0) | 0; // the "| 0" acts like math.floor
      };
    }(Math.log, Math.LN2);
  }
})());
((() => {
  if (typeof Math.trunc === 'undefined') {
    Math.trunc = function (x) {
      if (isNaN(x)) {
        return NaN;
      }
      if (x > 0) {
        return Math.floor(x);
      }
      return Math.ceil(x);
    };
  }
})());
//endregion
//region block: imports
var imul_0 = Math.imul;
var trunc = Math.trunc;
var isView = ArrayBuffer.isView;
var clz32 = Math.clz32;
//endregion
//region block: pre-declaration
class CharSequence {}
class Number_0 {}
class Exception extends Error {
  static new_kotlin_Exception_f32mds_k$() {
    var $this = createExternalThis(this, Error, [null]);
    setPropertiesToThrowableInstance($this);
    Exception$init_kotlin_Exception($this);
    return $this;
  }
  static new_kotlin_Exception_hsqbop_k$(message) {
    var $this = createExternalThis(this, Error, [message]);
    setPropertiesToThrowableInstance($this, message);
    Exception$init_kotlin_Exception($this);
    return $this;
  }
}
class RuntimeException extends Exception {
  static new_kotlin_RuntimeException_29f9zq_k$() {
    var $this = this.new_kotlin_Exception_f32mds_k$();
    RuntimeException$init_kotlin_RuntimeException($this);
    return $this;
  }
  static new_kotlin_RuntimeException_xu1s8h_k$(message) {
    var $this = this.new_kotlin_Exception_hsqbop_k$(message);
    RuntimeException$init_kotlin_RuntimeException($this);
    return $this;
  }
}
class UnsupportedOperationException extends RuntimeException {
  static new_kotlin_UnsupportedOperationException_cv3bvm_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    UnsupportedOperationException$init_kotlin_UnsupportedOperationException($this);
    return $this;
  }
  static new_kotlin_UnsupportedOperationException_chzcdl_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    UnsupportedOperationException$init_kotlin_UnsupportedOperationException($this);
    return $this;
  }
}
class IllegalArgumentException extends RuntimeException {
  static new_kotlin_IllegalArgumentException_pv5o3f_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    IllegalArgumentException$init_kotlin_IllegalArgumentException($this);
    return $this;
  }
  static new_kotlin_IllegalArgumentException_sfqr8_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    IllegalArgumentException$init_kotlin_IllegalArgumentException($this);
    return $this;
  }
}
class NoSuchElementException extends RuntimeException {
  static new_kotlin_NoSuchElementException_wy3d4q_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    NoSuchElementException$init_kotlin_NoSuchElementException($this);
    return $this;
  }
  static new_kotlin_NoSuchElementException_eborbh_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    NoSuchElementException$init_kotlin_NoSuchElementException($this);
    return $this;
  }
}
class IndexOutOfBoundsException extends RuntimeException {
  static new_kotlin_IndexOutOfBoundsException_cc7xqw_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    IndexOutOfBoundsException$init_kotlin_IndexOutOfBoundsException($this);
    return $this;
  }
  static new_kotlin_IndexOutOfBoundsException_ddr8db_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    IndexOutOfBoundsException$init_kotlin_IndexOutOfBoundsException($this);
    return $this;
  }
}
class IllegalStateException extends RuntimeException {
  static new_kotlin_IllegalStateException_1wtnp1_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    IllegalStateException$init_kotlin_IllegalStateException($this);
    return $this;
  }
  static new_kotlin_IllegalStateException_w47ei6_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    IllegalStateException$init_kotlin_IllegalStateException($this);
    return $this;
  }
}
class ConcurrentModificationException extends RuntimeException {
  static new_kotlin_ConcurrentModificationException_fy07nh_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    ConcurrentModificationException$init_kotlin_ConcurrentModificationException($this);
    return $this;
  }
  static new_kotlin_ConcurrentModificationException_snpq2y_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    ConcurrentModificationException$init_kotlin_ConcurrentModificationException($this);
    return $this;
  }
}
class ArithmeticException extends RuntimeException {
  static new_kotlin_ArithmeticException_t7nj4q_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    ArithmeticException$init_kotlin_ArithmeticException($this);
    return $this;
  }
  static new_kotlin_ArithmeticException_y2sjkx_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    ArithmeticException$init_kotlin_ArithmeticException($this);
    return $this;
  }
}
class Error_0 extends Error {
  static new_kotlin_Error_8ce653_k$() {
    var $this = createExternalThis(this, Error, [null]);
    setPropertiesToThrowableInstance($this);
    Error$init_kotlin_Error($this);
    return $this;
  }
  static new_kotlin_Error_cvq542_k$(message) {
    var $this = createExternalThis(this, Error, [message]);
    setPropertiesToThrowableInstance($this, message);
    Error$init_kotlin_Error($this);
    return $this;
  }
  static new_kotlin_Error_aez7v8_k$(message, cause) {
    var $this = createExternalThis(this, Error, [message, setupCauseParameter(cause)]);
    setPropertiesToThrowableInstance($this, message, cause);
    Error$init_kotlin_Error($this);
    return $this;
  }
}
class NoClassDefFoundError extends Error_0 {
  static new_kotlin_NoClassDefFoundError_ppwr2k_k$(message) {
    var $this = this.new_kotlin_Error_cvq542_k$(message);
    NoClassDefFoundError$init_kotlin_NoClassDefFoundError($this);
    return $this;
  }
}
class ExceptionInInitializerError extends Error_0 {
  static new_kotlin_ExceptionInInitializerError_ety30s_k$(cause) {
    var $this = this.new_kotlin_Error_aez7v8_k$(null, cause);
    ExceptionInInitializerError$init_kotlin_ExceptionInInitializerError($this);
    return $this;
  }
}
class NullPointerException extends RuntimeException {
  static new_kotlin_NullPointerException_q6jd54_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    NullPointerException$init_kotlin_NullPointerException($this);
    return $this;
  }
}
class ClassCastException extends RuntimeException {
  static new_kotlin_ClassCastException_zhuhe1_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    ClassCastException$init_kotlin_ClassCastException($this);
    return $this;
  }
}
class Char$Companion {
  constructor() {
    Char$Companion$instance = this;
    this.MIN_VALUE_1 = Char$__init__impl__fq95zl(0);
    this.MAX_VALUE_1 = Char$__init__impl__fq95zl(65535);
    this.MIN_HIGH_SURROGATE_1 = Char$__init__impl__fq95zl(55296);
    this.MAX_HIGH_SURROGATE_1 = Char$__init__impl__fq95zl(56319);
    this.MIN_LOW_SURROGATE_1 = Char$__init__impl__fq95zl(56320);
    this.MAX_LOW_SURROGATE_1 = Char$__init__impl__fq95zl(57343);
    this.MIN_SURROGATE_1 = Char$__init__impl__fq95zl(55296);
    this.MAX_SURROGATE_1 = Char$__init__impl__fq95zl(57343);
    this.SIZE_BYTES_1 = 2;
    this.SIZE_BITS_1 = 16;
  }
}
class Char {
  constructor(value) {
    Char$Companion$getInstance();
    this.value_1 = value;
  }
  compareTo_n4tmpx_k$(other) {
    return Char$compareTo_impl_dm7mnv(this.value_1, other);
  }
  compareTo_hpufkf_k$(other) {
    return Char$compareTo_impl_dm7mnv_0(this, other);
  }
  toString() {
    return toString(this.value_1);
  }
  equals(other) {
    return Char$equals_impl_ep056o(this.value_1, other);
  }
  hashCode() {
    return Char$hashCode_impl_sv5zx8(this.value_1);
  }
}
class Iterable {}
class Collection {}
class KtSet {}
class KtList {}
class Map$Entry {}
class KtMap {}
class Enum$Companion {}
class Enum {
  constructor(name, ordinal) {
    this.name_1 = name;
    this.ordinal_1 = ordinal;
  }
  compareTo_30rs7w_k$(other) {
    return compareTo_0(this.ordinal_1, other.ordinal_1);
  }
  compareTo_hpufkf_k$(other) {
    var tmp = ensureNotNull(other);
    return this.compareTo_30rs7w_k$(tmp instanceof Enum ? tmp : THROW_CCE());
  }
  equals(other) {
    return this === other;
  }
  hashCode() {
    return identityHashCode(this);
  }
  toString() {
    return this.name_1;
  }
}
class Long extends Number_0 {
  toString() {
    return toStringImpl(this, 10);
  }
}
class FunctionAdapter {}
class ToStringTableEntry {
  constructor(w, d, mHat, paddingZeros) {
    this.w_1 = w;
    this.d_1 = d;
    this.mHat_1 = mHat;
    this.paddingZeros_1 = paddingZeros;
  }
}
class Comparator {}
class Unit {
  toString() {
    return 'kotlin.Unit';
  }
}
class AbstractCollection {
  static new_kotlin_collections_AbstractCollection_s1tlv0_k$($box) {
    return createThis(this, $box);
  }
  contains_aljjnj_k$(element) {
    var tmp$ret$0;
    $l$block_0: {
      // Inline function 'kotlin.collections.any' call
      var tmp;
      if (isInterface(this, Collection)) {
        tmp = this.isEmpty_y1axqb_k$();
      } else {
        tmp = false;
      }
      if (tmp) {
        tmp$ret$0 = false;
        break $l$block_0;
      }
      var _iterator__ex2g4s = this.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element_0 = _iterator__ex2g4s.next_20eer_k$();
        if (equals(element_0, element)) {
          tmp$ret$0 = true;
          break $l$block_0;
        }
      }
      tmp$ret$0 = false;
    }
    return tmp$ret$0;
  }
  containsAll_xk45fg_k$(elements) {
    var tmp$ret$0;
    $l$block_0: {
      // Inline function 'kotlin.collections.all' call
      var tmp;
      if (isInterface(elements, Collection)) {
        tmp = elements.isEmpty_y1axqb_k$();
      } else {
        tmp = false;
      }
      if (tmp) {
        tmp$ret$0 = true;
        break $l$block_0;
      }
      var _iterator__ex2g4s = elements.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        if (!this.contains_aljjnj_k$(element)) {
          tmp$ret$0 = false;
          break $l$block_0;
        }
      }
      tmp$ret$0 = true;
    }
    return tmp$ret$0;
  }
  isEmpty_y1axqb_k$() {
    return this.get_size_woubt6_k$() === 0;
  }
  toString() {
    return joinToString_0(this, ', ', '[', ']', VOID, VOID, AbstractCollection$AbstractCollection$toString$lambda(this));
  }
  toArray() {
    return collectionToArray(this);
  }
}
class AbstractMutableCollection extends AbstractCollection {
  static new_kotlin_collections_AbstractMutableCollection_jgoj1k_k$() {
    return this.new_kotlin_collections_AbstractCollection_s1tlv0_k$();
  }
  addAll_4lah1e_k$(elements) {
    this.checkIsMutable_jn1ih0_k$();
    var modified = false;
    var _iterator__ex2g4s = elements.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      if (this.add_utx5q5_k$(element))
        modified = true;
    }
    return modified;
  }
  toJSON() {
    return this.toArray();
  }
  checkIsMutable_jn1ih0_k$() {
  }
}
class AbstractMutableList$IteratorImpl {
  constructor($outer, $box) {
    boxApply(this, $box);
    this.$this_1 = $outer;
    this.index_1 = 0;
    this.last_1 = -1;
  }
  hasNext_bitz1p_k$() {
    return this.index_1 < this.$this_1.get_size_woubt6_k$();
  }
  next_20eer_k$() {
    if (!this.hasNext_bitz1p_k$())
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.last_1 = _unary__edvuaz;
    return this.$this_1.get_c1px32_k$(this.last_1);
  }
  remove_ldkf9o_k$() {
    // Inline function 'kotlin.check' call
    if (!!(this.last_1 === -1)) {
      var message = 'Call next() or previous() before removing element from the iterator.';
      throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$(toString_1(message));
    }
    this.$this_1.removeAt_6niowx_k$(this.last_1);
    this.index_1 = this.last_1;
    this.last_1 = -1;
  }
}
class AbstractMutableList$ListIteratorImpl extends AbstractMutableList$IteratorImpl {
  constructor($outer, index, $box) {
    if ($box === VOID)
      $box = {};
    $box.$this_2 = $outer;
    super($outer, $box);
    AbstractList$Companion$instance.checkPositionIndex_w4k0on_k$(index, this.$this_2.get_size_woubt6_k$());
    this.index_1 = index;
  }
}
class AbstractMutableList extends AbstractMutableCollection {
  static new_kotlin_collections_AbstractMutableList_ddn594_k$() {
    var $this = this.new_kotlin_collections_AbstractMutableCollection_jgoj1k_k$();
    $this.modCount_1 = 0;
    return $this;
  }
  add_utx5q5_k$(element) {
    this.checkIsMutable_jn1ih0_k$();
    this.add_dl6gt3_k$(this.get_size_woubt6_k$(), element);
    return true;
  }
  clear_j9egeb_k$() {
    this.checkIsMutable_jn1ih0_k$();
    this.removeRange_sm1kzt_k$(0, this.get_size_woubt6_k$());
  }
  iterator_jk1svi_k$() {
    return new AbstractMutableList$IteratorImpl(this);
  }
  contains_aljjnj_k$(element) {
    return this.indexOf_si1fv9_k$(element) >= 0;
  }
  indexOf_si1fv9_k$(element) {
    var tmp$ret$0;
    $l$block: {
      // Inline function 'kotlin.collections.indexOfFirst' call
      var index = 0;
      var _iterator__ex2g4s = this.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var item = _iterator__ex2g4s.next_20eer_k$();
        if (equals(item, element)) {
          tmp$ret$0 = index;
          break $l$block;
        }
        index = index + 1 | 0;
      }
      tmp$ret$0 = -1;
    }
    return tmp$ret$0;
  }
  listIterator_70e65o_k$(index) {
    return new AbstractMutableList$ListIteratorImpl(this, index);
  }
  subList_xle3r2_k$(fromIndex, toIndex) {
    return AbstractMutableList$SubList.new_kotlin_collections_AbstractMutableList_SubList_jn63x8_k$(this, fromIndex, toIndex);
  }
  removeRange_sm1kzt_k$(fromIndex, toIndex) {
    var iterator = this.listIterator_70e65o_k$(fromIndex);
    // Inline function 'kotlin.repeat' call
    var times = toIndex - fromIndex | 0;
    var inductionVariable = 0;
    if (inductionVariable < times)
      do {
        var index = inductionVariable;
        inductionVariable = inductionVariable + 1 | 0;
        iterator.next_20eer_k$();
        iterator.remove_ldkf9o_k$();
      }
       while (inductionVariable < times);
  }
  equals(other) {
    if (other === this)
      return true;
    if (!(!(other == null) && isInterface(other, KtList)))
      return false;
    return AbstractList$Companion$instance.orderedEquals_u132tq_k$(this, other);
  }
  hashCode() {
    return AbstractList$Companion$instance.orderedHashCode_bw6kwp_k$(this);
  }
}
class AbstractMutableList$SubList extends AbstractMutableList {
  constructor(list, fromIndex, toIndex) {
    return new.target.new_kotlin_collections_AbstractMutableList_SubList_jn63x8_k$(list, fromIndex, toIndex);
  }
  static new_kotlin_collections_AbstractMutableList_SubList_jn63x8_k$(list, fromIndex, toIndex) {
    var $this = this.new_kotlin_collections_AbstractMutableList_ddn594_k$();
    $this.list_1 = list;
    $this.fromIndex_1 = fromIndex;
    $this._size_1 = 0;
    AbstractList$Companion$instance.checkRangeIndexes_mmy49x_k$($this.fromIndex_1, toIndex, $this.list_1.get_size_woubt6_k$());
    $this._size_1 = toIndex - $this.fromIndex_1 | 0;
    return $this;
  }
  add_dl6gt3_k$(index, element) {
    AbstractList$Companion$instance.checkPositionIndex_w4k0on_k$(index, this._size_1);
    this.list_1.add_dl6gt3_k$(this.fromIndex_1 + index | 0, element);
    this._size_1 = this._size_1 + 1 | 0;
  }
  get_c1px32_k$(index) {
    AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, this._size_1);
    return this.list_1.get_c1px32_k$(this.fromIndex_1 + index | 0);
  }
  removeAt_6niowx_k$(index) {
    AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, this._size_1);
    var result = this.list_1.removeAt_6niowx_k$(this.fromIndex_1 + index | 0);
    this._size_1 = this._size_1 - 1 | 0;
    return result;
  }
  set_82063s_k$(index, element) {
    AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, this._size_1);
    return this.list_1.set_82063s_k$(this.fromIndex_1 + index | 0, element);
  }
  removeRange_sm1kzt_k$(fromIndex, toIndex) {
    this.list_1.removeRange_sm1kzt_k$(this.fromIndex_1 + fromIndex | 0, this.fromIndex_1 + toIndex | 0);
    this._size_1 = this._size_1 - (toIndex - fromIndex | 0) | 0;
  }
  get_size_woubt6_k$() {
    return this._size_1;
  }
  checkIsMutable_jn1ih0_k$() {
    return this.list_1.checkIsMutable_jn1ih0_k$();
  }
}
class AbstractMap {
  static new_kotlin_collections_AbstractMap_5v98o7_k$() {
    var $this = createThis(this);
    $this._keys_1 = null;
    $this._values_1 = null;
    return $this;
  }
  containsKey_aw81wo_k$(key) {
    return !(AbstractMap$implFindEntry(this, key) == null);
  }
  containsValue_yf2ykl_k$(value) {
    var tmp0 = this.get_entries_p20ztl_k$();
    var tmp$ret$0;
    $l$block_0: {
      // Inline function 'kotlin.collections.any' call
      var tmp;
      if (isInterface(tmp0, Collection)) {
        tmp = tmp0.isEmpty_y1axqb_k$();
      } else {
        tmp = false;
      }
      if (tmp) {
        tmp$ret$0 = false;
        break $l$block_0;
      }
      var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        if (equals(element.get_value_j01efc_k$(), value)) {
          tmp$ret$0 = true;
          break $l$block_0;
        }
      }
      tmp$ret$0 = false;
    }
    return tmp$ret$0;
  }
  containsEntry_50dpfo_k$(entry) {
    if (!(!(entry == null) && isInterface(entry, Map$Entry)))
      return false;
    var key = entry.get_key_18j28a_k$();
    var value = entry.get_value_j01efc_k$();
    // Inline function 'kotlin.collections.get' call
    var ourValue = (isInterface(this, KtMap) ? this : THROW_CCE()).get_wei43m_k$(key);
    if (!equals(value, ourValue)) {
      return false;
    }
    var tmp;
    if (ourValue == null) {
      // Inline function 'kotlin.collections.containsKey' call
      tmp = !(isInterface(this, KtMap) ? this : THROW_CCE()).containsKey_aw81wo_k$(key);
    } else {
      tmp = false;
    }
    if (tmp) {
      return false;
    }
    return true;
  }
  equals(other) {
    if (other === this)
      return true;
    if (!(!(other == null) && isInterface(other, KtMap)))
      return false;
    if (!(this.get_size_woubt6_k$() === other.get_size_woubt6_k$()))
      return false;
    var tmp0 = other.get_entries_p20ztl_k$();
    var tmp$ret$0;
    $l$block_0: {
      // Inline function 'kotlin.collections.all' call
      var tmp;
      if (isInterface(tmp0, Collection)) {
        tmp = tmp0.isEmpty_y1axqb_k$();
      } else {
        tmp = false;
      }
      if (tmp) {
        tmp$ret$0 = true;
        break $l$block_0;
      }
      var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        if (!this.containsEntry_50dpfo_k$(element)) {
          tmp$ret$0 = false;
          break $l$block_0;
        }
      }
      tmp$ret$0 = true;
    }
    return tmp$ret$0;
  }
  get_wei43m_k$(key) {
    var tmp0_safe_receiver = AbstractMap$implFindEntry(this, key);
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.get_value_j01efc_k$();
  }
  hashCode() {
    return hashCode(this.get_entries_p20ztl_k$());
  }
  isEmpty_y1axqb_k$() {
    return this.get_size_woubt6_k$() === 0;
  }
  get_size_woubt6_k$() {
    return this.get_entries_p20ztl_k$().get_size_woubt6_k$();
  }
  get_keys_wop4xp_k$() {
    if (this._keys_1 == null) {
      this._keys_1 = AbstractMap$keys$1.new_kotlin_collections_AbstractMap__no_name_provided__tjdmmj_k$(this);
    }
    return ensureNotNull(this._keys_1);
  }
  toString() {
    var tmp = this.get_entries_p20ztl_k$();
    return joinToString_0(tmp, ', ', '{', '}', VOID, VOID, AbstractMap$AbstractMap$toString$lambda(this));
  }
}
class AbstractMutableMap extends AbstractMap {
  static new_kotlin_collections_AbstractMutableMap_wd9kkp_k$() {
    var $this = this.new_kotlin_collections_AbstractMap_5v98o7_k$();
    $this.keysView_1 = null;
    $this.valuesView_1 = null;
    return $this;
  }
  createKeysView_aa1bmb_k$() {
    return HashMapKeysDefault.new_kotlin_collections_HashMapKeysDefault_648rfm_k$(this);
  }
  createValuesView_4isqvv_k$() {
    return HashMapValuesDefault.new_kotlin_collections_HashMapValuesDefault_49ry7k_k$(this);
  }
  get_keys_wop4xp_k$() {
    var tmp0_elvis_lhs = this.keysView_1;
    var tmp;
    if (tmp0_elvis_lhs == null) {
      // Inline function 'kotlin.also' call
      var this_0 = this.createKeysView_aa1bmb_k$();
      this.keysView_1 = this_0;
      tmp = this_0;
    } else {
      tmp = tmp0_elvis_lhs;
    }
    return tmp;
  }
  get_values_ksazhn_k$() {
    var tmp0_elvis_lhs = this.valuesView_1;
    var tmp;
    if (tmp0_elvis_lhs == null) {
      // Inline function 'kotlin.also' call
      var this_0 = this.createValuesView_4isqvv_k$();
      this.valuesView_1 = this_0;
      tmp = this_0;
    } else {
      tmp = tmp0_elvis_lhs;
    }
    return tmp;
  }
  checkIsMutable_jn1ih0_k$() {
  }
}
class AbstractMutableSet extends AbstractMutableCollection {
  static new_kotlin_collections_AbstractMutableSet_v3jhzq_k$() {
    return this.new_kotlin_collections_AbstractMutableCollection_jgoj1k_k$();
  }
  equals(other) {
    if (other === this)
      return true;
    if (!(!(other == null) && isInterface(other, KtSet)))
      return false;
    return AbstractSet$Companion$instance.setEquals_mjzluv_k$(this, other);
  }
  hashCode() {
    return AbstractSet$Companion$instance.unorderedHashCode_usxzla_k$(this);
  }
}
class ArrayList$Companion {
  constructor() {
    ArrayList$Companion$instance = this;
    // Inline function 'kotlin.also' call
    var this_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(0);
    this_0.isReadOnly_1 = true;
    this.Empty_1 = this_0;
  }
}
class ArrayList extends AbstractMutableList {
  constructor(array) {
    return new.target.new_kotlin_collections_ArrayList_qfbsh5_k$(array);
  }
  static new_kotlin_collections_ArrayList_qfbsh5_k$(array) {
    ArrayList$Companion$getInstance();
    ArrayList$static_init();
    var $this = this.new_kotlin_collections_AbstractMutableList_ddn594_k$();
    $this.array_1 = array;
    $this.isReadOnly_1 = false;
    return $this;
  }
  static new_kotlin_collections_ArrayList_ony0vx_k$() {
    ArrayList$Companion$getInstance();
    ArrayList$static_init();
    // Inline function 'kotlin.emptyArray' call
    var tmp$ret$0 = [];
    return this.new_kotlin_collections_ArrayList_qfbsh5_k$(tmp$ret$0);
  }
  static new_kotlin_collections_ArrayList_tdd6ob_k$(initialCapacity) {
    ArrayList$Companion$getInstance();
    ArrayList$static_init();
    // Inline function 'kotlin.emptyArray' call
    var tmp$ret$0 = [];
    var $this = this.new_kotlin_collections_ArrayList_qfbsh5_k$(tmp$ret$0);
    // Inline function 'kotlin.require' call
    if (!(initialCapacity >= 0)) {
      var message = 'Negative initial capacity: ' + initialCapacity;
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
    }
    return $this;
  }
  static new_kotlin_collections_ArrayList_603np_k$(elements) {
    ArrayList$Companion$getInstance();
    ArrayList$static_init();
    // Inline function 'kotlin.collections.toTypedArray' call
    var tmp$ret$0 = copyToArray(elements);
    return this.new_kotlin_collections_ArrayList_qfbsh5_k$(tmp$ret$0);
  }
  get_size_woubt6_k$() {
    return this.array_1.length;
  }
  get_c1px32_k$(index) {
    return this.array_1[ArrayList$rangeCheck(this, index)];
  }
  set_82063s_k$(index, element) {
    this.checkIsMutable_jn1ih0_k$();
    ArrayList$rangeCheck(this, index);
    // Inline function 'kotlin.apply' call
    var this_0 = this.array_1[index];
    this.array_1[index] = element;
    return this_0;
  }
  add_utx5q5_k$(element) {
    this.checkIsMutable_jn1ih0_k$();
    // Inline function 'kotlin.js.asDynamic' call
    this.array_1.push(element);
    this.modCount_1 = this.modCount_1 + 1 | 0;
    return true;
  }
  add_dl6gt3_k$(index, element) {
    this.checkIsMutable_jn1ih0_k$();
    // Inline function 'kotlin.js.asDynamic' call
    this.array_1.splice(ArrayList$insertionRangeCheck(this, index), 0, element);
    this.modCount_1 = this.modCount_1 + 1 | 0;
  }
  removeAt_6niowx_k$(index) {
    this.checkIsMutable_jn1ih0_k$();
    ArrayList$rangeCheck(this, index);
    this.modCount_1 = this.modCount_1 + 1 | 0;
    var tmp;
    if (index === get_lastIndex(this)) {
      // Inline function 'kotlin.js.asDynamic' call
      tmp = this.array_1.pop();
    } else {
      // Inline function 'kotlin.js.asDynamic' call
      tmp = this.array_1.splice(index, 1)[0];
    }
    return tmp;
  }
  removeRange_sm1kzt_k$(fromIndex, toIndex) {
    this.checkIsMutable_jn1ih0_k$();
    this.modCount_1 = this.modCount_1 + 1 | 0;
    // Inline function 'kotlin.js.asDynamic' call
    this.array_1.splice(fromIndex, toIndex - fromIndex | 0);
  }
  clear_j9egeb_k$() {
    this.checkIsMutable_jn1ih0_k$();
    // Inline function 'kotlin.emptyArray' call
    this.array_1 = [];
    this.modCount_1 = this.modCount_1 + 1 | 0;
  }
  indexOf_si1fv9_k$(element) {
    return indexOf(this.array_1, element);
  }
  toString() {
    return arrayToString(this.array_1);
  }
  toArray_jjyjqa_k$() {
    return [].slice.call(this.array_1);
  }
  toArray() {
    return this.toArray_jjyjqa_k$();
  }
  checkIsMutable_jn1ih0_k$() {
    if (this.isReadOnly_1)
      throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
}
class HashMap extends AbstractMutableMap {
  static new_kotlin_collections_HashMap_xg4pkp_k$(internalMap) {
    var $this = this.new_kotlin_collections_AbstractMutableMap_wd9kkp_k$();
    HashMap$init_kotlin_collections_HashMap($this);
    $this.internalMap_1 = internalMap;
    return $this;
  }
  static new_kotlin_collections_HashMap_2a5kxx_k$() {
    return this.new_kotlin_collections_HashMap_xg4pkp_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_iefrky_k$());
  }
  static new_kotlin_collections_HashMap_kycc7v_k$(initialCapacity, loadFactor) {
    return this.new_kotlin_collections_HashMap_xg4pkp_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_uj162q_k$(initialCapacity, loadFactor));
  }
  static new_kotlin_collections_HashMap_5ewlp_k$(initialCapacity) {
    return this.new_kotlin_collections_HashMap_kycc7v_k$(initialCapacity, 1.0);
  }
  static new_kotlin_collections_HashMap_gc38m_k$(original) {
    return this.new_kotlin_collections_HashMap_xg4pkp_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_c4hmjh_k$(original));
  }
  containsKey_aw81wo_k$(key) {
    return this.internalMap_1.contains_vbgn2f_k$(key);
  }
  containsValue_yf2ykl_k$(value) {
    return this.internalMap_1.containsValue_yf2ykl_k$(value);
  }
  createKeysView_aa1bmb_k$() {
    return HashMapKeys.new_kotlin_collections_HashMapKeys_s1wvpe_k$(this.internalMap_1);
  }
  createValuesView_4isqvv_k$() {
    return HashMapValues.new_kotlin_collections_HashMapValues_4lttdc_k$(this.internalMap_1);
  }
  get_entries_p20ztl_k$() {
    var tmp0_elvis_lhs = this.entriesView_1;
    var tmp;
    if (tmp0_elvis_lhs == null) {
      // Inline function 'kotlin.also' call
      var this_0 = HashMapEntrySet.new_kotlin_collections_HashMapEntrySet_7nlww9_k$(this.internalMap_1);
      this.entriesView_1 = this_0;
      tmp = this_0;
    } else {
      tmp = tmp0_elvis_lhs;
    }
    return tmp;
  }
  get_wei43m_k$(key) {
    return this.internalMap_1.get_wei43m_k$(key);
  }
  put_4fpzoq_k$(key, value) {
    return this.internalMap_1.put_4fpzoq_k$(key, value);
  }
  get_size_woubt6_k$() {
    return this.internalMap_1.get_size_woubt6_k$();
  }
  putAll_wgg6cj_k$(from) {
    return this.internalMap_1.putAll_wgg6cj_k$(from);
  }
}
class HashMapKeys extends AbstractMutableSet {
  constructor(backing) {
    return new.target.new_kotlin_collections_HashMapKeys_s1wvpe_k$(backing);
  }
  static new_kotlin_collections_HashMapKeys_s1wvpe_k$(backing) {
    var $this = this.new_kotlin_collections_AbstractMutableSet_v3jhzq_k$();
    $this.backing_1 = backing;
    return $this;
  }
  get_size_woubt6_k$() {
    return this.backing_1.get_size_woubt6_k$();
  }
  isEmpty_y1axqb_k$() {
    return this.backing_1.get_size_woubt6_k$() === 0;
  }
  contains_aljjnj_k$(element) {
    return this.backing_1.contains_vbgn2f_k$(element);
  }
  add_utx5q5_k$(element) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  addAll_4lah1e_k$(elements) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  iterator_jk1svi_k$() {
    return this.backing_1.keysIterator_mjslfm_k$();
  }
  checkIsMutable_jn1ih0_k$() {
    return this.backing_1.checkIsMutable_h5js84_k$();
  }
}
class HashMapValues extends AbstractMutableCollection {
  constructor(backing) {
    return new.target.new_kotlin_collections_HashMapValues_4lttdc_k$(backing);
  }
  static new_kotlin_collections_HashMapValues_4lttdc_k$(backing) {
    var $this = this.new_kotlin_collections_AbstractMutableCollection_jgoj1k_k$();
    $this.backing_1 = backing;
    return $this;
  }
  get_size_woubt6_k$() {
    return this.backing_1.get_size_woubt6_k$();
  }
  isEmpty_y1axqb_k$() {
    return this.backing_1.get_size_woubt6_k$() === 0;
  }
  contains_m22g8e_k$(element) {
    return this.backing_1.containsValue_yf2ykl_k$(element);
  }
  contains_aljjnj_k$(element) {
    if (!true)
      return false;
    return this.contains_m22g8e_k$(element);
  }
  add_sqnzo4_k$(element) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  add_utx5q5_k$(element) {
    return this.add_sqnzo4_k$(element);
  }
  iterator_jk1svi_k$() {
    return this.backing_1.valuesIterator_3ptos0_k$();
  }
  checkIsMutable_jn1ih0_k$() {
    return this.backing_1.checkIsMutable_h5js84_k$();
  }
}
class HashMapEntrySetBase extends AbstractMutableSet {
  static new_kotlin_collections_HashMapEntrySetBase_d1wqzd_k$(backing) {
    var $this = this.new_kotlin_collections_AbstractMutableSet_v3jhzq_k$();
    $this.backing_1 = backing;
    return $this;
  }
  get_size_woubt6_k$() {
    return this.backing_1.get_size_woubt6_k$();
  }
  isEmpty_y1axqb_k$() {
    return this.backing_1.get_size_woubt6_k$() === 0;
  }
  contains_pftbw2_k$(element) {
    return this.backing_1.containsEntry_jg6xfi_k$(element);
  }
  contains_aljjnj_k$(element) {
    if (!(!(element == null) && isInterface(element, Map$Entry)))
      return false;
    var tmp = ensureNotNull(element);
    return this.contains_pftbw2_k$(isInterface(tmp, Map$Entry) ? tmp : THROW_CCE());
  }
  add_k8z7xs_k$(element) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  add_utx5q5_k$(element) {
    var tmp = ensureNotNull(element);
    return this.add_k8z7xs_k$(isInterface(tmp, Map$Entry) ? tmp : THROW_CCE());
  }
  addAll_4lah1e_k$(elements) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  containsAll_xk45fg_k$(elements) {
    return this.backing_1.containsAllEntries_5fw10l_k$(elements);
  }
  checkIsMutable_jn1ih0_k$() {
    return this.backing_1.checkIsMutable_h5js84_k$();
  }
}
class HashMapEntrySet extends HashMapEntrySetBase {
  constructor(backing) {
    return new.target.new_kotlin_collections_HashMapEntrySet_7nlww9_k$(backing);
  }
  static new_kotlin_collections_HashMapEntrySet_7nlww9_k$(backing) {
    return this.new_kotlin_collections_HashMapEntrySetBase_d1wqzd_k$(backing);
  }
  iterator_jk1svi_k$() {
    return this.backing_1.entriesIterator_or017i_k$();
  }
}
class HashMapKeysDefault$iterator$1 {
  constructor($entryIterator) {
    this.$entryIterator_1 = $entryIterator;
  }
  hasNext_bitz1p_k$() {
    return this.$entryIterator_1.hasNext_bitz1p_k$();
  }
  next_20eer_k$() {
    return this.$entryIterator_1.next_20eer_k$().get_key_18j28a_k$();
  }
}
class HashMapKeysDefault extends AbstractMutableSet {
  constructor(backingMap) {
    return new.target.new_kotlin_collections_HashMapKeysDefault_648rfm_k$(backingMap);
  }
  static new_kotlin_collections_HashMapKeysDefault_648rfm_k$(backingMap) {
    var $this = this.new_kotlin_collections_AbstractMutableSet_v3jhzq_k$();
    $this.backingMap_1 = backingMap;
    return $this;
  }
  add_b330zt_k$(element) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_chzcdl_k$('Add is not supported on keys');
  }
  add_utx5q5_k$(element) {
    return this.add_b330zt_k$(element);
  }
  contains_vbgn2f_k$(element) {
    return this.backingMap_1.containsKey_aw81wo_k$(element);
  }
  contains_aljjnj_k$(element) {
    if (!true)
      return false;
    return this.contains_vbgn2f_k$(element);
  }
  iterator_jk1svi_k$() {
    var entryIterator = this.backingMap_1.get_entries_p20ztl_k$().iterator_jk1svi_k$();
    return new HashMapKeysDefault$iterator$1(entryIterator);
  }
  get_size_woubt6_k$() {
    return this.backingMap_1.get_size_woubt6_k$();
  }
  checkIsMutable_jn1ih0_k$() {
    return this.backingMap_1.checkIsMutable_jn1ih0_k$();
  }
}
class HashMapValuesDefault$iterator$1 {
  constructor($entryIterator) {
    this.$entryIterator_1 = $entryIterator;
  }
  hasNext_bitz1p_k$() {
    return this.$entryIterator_1.hasNext_bitz1p_k$();
  }
  next_20eer_k$() {
    return this.$entryIterator_1.next_20eer_k$().get_value_j01efc_k$();
  }
}
class HashMapValuesDefault extends AbstractMutableCollection {
  constructor(backingMap) {
    return new.target.new_kotlin_collections_HashMapValuesDefault_49ry7k_k$(backingMap);
  }
  static new_kotlin_collections_HashMapValuesDefault_49ry7k_k$(backingMap) {
    var $this = this.new_kotlin_collections_AbstractMutableCollection_jgoj1k_k$();
    $this.backingMap_1 = backingMap;
    return $this;
  }
  add_sqnzo4_k$(element) {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_chzcdl_k$('Add is not supported on values');
  }
  add_utx5q5_k$(element) {
    return this.add_sqnzo4_k$(element);
  }
  contains_m22g8e_k$(element) {
    return this.backingMap_1.containsValue_yf2ykl_k$(element);
  }
  contains_aljjnj_k$(element) {
    if (!true)
      return false;
    return this.contains_m22g8e_k$(element);
  }
  iterator_jk1svi_k$() {
    var entryIterator = this.backingMap_1.get_entries_p20ztl_k$().iterator_jk1svi_k$();
    return new HashMapValuesDefault$iterator$1(entryIterator);
  }
  get_size_woubt6_k$() {
    return this.backingMap_1.get_size_woubt6_k$();
  }
  checkIsMutable_jn1ih0_k$() {
    return this.backingMap_1.checkIsMutable_jn1ih0_k$();
  }
}
class HashSet extends AbstractMutableSet {
  static new_kotlin_collections_HashSet_1vjklh_k$(map) {
    var $this = this.new_kotlin_collections_AbstractMutableSet_v3jhzq_k$();
    HashSet$init_kotlin_collections_HashSet($this);
    $this.internalMap_1 = map;
    return $this;
  }
  static new_kotlin_collections_HashSet_ovxcsm_k$() {
    return this.new_kotlin_collections_HashSet_1vjklh_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_iefrky_k$());
  }
  static new_kotlin_collections_HashSet_4fs03s_k$(elements) {
    var $this = this.new_kotlin_collections_HashSet_1vjklh_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_jnbws6_k$(elements.get_size_woubt6_k$()));
    var _iterator__ex2g4s = elements.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      $this.internalMap_1.put_4fpzoq_k$(element, true);
    }
    return $this;
  }
  static new_kotlin_collections_HashSet_uopk62_k$(initialCapacity, loadFactor) {
    return this.new_kotlin_collections_HashSet_1vjklh_k$(InternalHashMap.new_kotlin_collections_InternalHashMap_uj162q_k$(initialCapacity, loadFactor));
  }
  static new_kotlin_collections_HashSet_9nbh5e_k$(initialCapacity) {
    return this.new_kotlin_collections_HashSet_uopk62_k$(initialCapacity, 1.0);
  }
  add_utx5q5_k$(element) {
    return this.internalMap_1.put_4fpzoq_k$(element, true) == null;
  }
  contains_aljjnj_k$(element) {
    return this.internalMap_1.contains_vbgn2f_k$(element);
  }
  isEmpty_y1axqb_k$() {
    return this.internalMap_1.get_size_woubt6_k$() === 0;
  }
  iterator_jk1svi_k$() {
    return this.internalMap_1.keysIterator_mjslfm_k$();
  }
  get_size_woubt6_k$() {
    return this.internalMap_1.get_size_woubt6_k$();
  }
}
class InternalHashMap$Companion {
  constructor() {
    this.MAGIC_1 = -1640531527;
    this.INITIAL_CAPACITY_1 = 8;
    this.INITIAL_MAX_PROBE_DISTANCE_1 = 2;
    this.TOMBSTONE_1 = -1;
  }
}
class InternalHashMap$Itr {
  constructor(map) {
    this.map_1 = map;
    this.index_1 = 0;
    this.lastIndex_1 = -1;
    this.expectedModCount_1 = this.map_1.modCount_1;
    this.initNext_evzkid_k$();
  }
  initNext_evzkid_k$() {
    while (this.index_1 < this.map_1.length_1 && this.map_1.presenceArray_1[this.index_1] < 0) {
      this.index_1 = this.index_1 + 1 | 0;
    }
  }
  hasNext_bitz1p_k$() {
    return this.index_1 < this.map_1.length_1;
  }
  checkForComodification_o4dljl_k$() {
    if (!(this.map_1.modCount_1 === this.expectedModCount_1))
      throw ConcurrentModificationException.new_kotlin_ConcurrentModificationException_fy07nh_k$();
  }
}
class InternalHashMap$KeysItr extends InternalHashMap$Itr {
  next_20eer_k$() {
    this.checkForComodification_o4dljl_k$();
    if (this.index_1 >= this.map_1.length_1)
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.lastIndex_1 = _unary__edvuaz;
    var result = this.map_1.keysArray_1[this.lastIndex_1];
    this.initNext_evzkid_k$();
    return result;
  }
}
class InternalHashMap$ValuesItr extends InternalHashMap$Itr {
  next_20eer_k$() {
    this.checkForComodification_o4dljl_k$();
    if (this.index_1 >= this.map_1.length_1)
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.lastIndex_1 = _unary__edvuaz;
    var result = ensureNotNull(this.map_1.valuesArray_1)[this.lastIndex_1];
    this.initNext_evzkid_k$();
    return result;
  }
}
class InternalHashMap$EntriesItr extends InternalHashMap$Itr {
  next_20eer_k$() {
    this.checkForComodification_o4dljl_k$();
    if (this.index_1 >= this.map_1.length_1)
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.lastIndex_1 = _unary__edvuaz;
    var result = new InternalHashMap$EntryRef(this.map_1, this.lastIndex_1);
    this.initNext_evzkid_k$();
    return result;
  }
  nextHashCode_b13whm_k$() {
    if (this.index_1 >= this.map_1.length_1)
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.lastIndex_1 = _unary__edvuaz;
    // Inline function 'kotlin.hashCode' call
    var tmp0_safe_receiver = this.map_1.keysArray_1[this.lastIndex_1];
    var tmp1_elvis_lhs = tmp0_safe_receiver == null ? null : hashCode(tmp0_safe_receiver);
    var tmp = tmp1_elvis_lhs == null ? 0 : tmp1_elvis_lhs;
    // Inline function 'kotlin.hashCode' call
    var tmp0_safe_receiver_0 = ensureNotNull(this.map_1.valuesArray_1)[this.lastIndex_1];
    var tmp1_elvis_lhs_0 = tmp0_safe_receiver_0 == null ? null : hashCode(tmp0_safe_receiver_0);
    var result = tmp ^ (tmp1_elvis_lhs_0 == null ? 0 : tmp1_elvis_lhs_0);
    this.initNext_evzkid_k$();
    return result;
  }
  nextAppendString_konuli_k$(sb) {
    if (this.index_1 >= this.map_1.length_1)
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    this.lastIndex_1 = _unary__edvuaz;
    var key = this.map_1.keysArray_1[this.lastIndex_1];
    if (equals(key, this.map_1))
      sb.append_22ad7x_k$('(this Map)');
    else
      sb.append_t8pm91_k$(key);
    sb.append_t84oo1_k$(Char$__init__impl__fq95zl(61));
    var value = ensureNotNull(this.map_1.valuesArray_1)[this.lastIndex_1];
    if (equals(value, this.map_1))
      sb.append_22ad7x_k$('(this Map)');
    else
      sb.append_t8pm91_k$(value);
    this.initNext_evzkid_k$();
  }
}
class InternalHashMap$EntryRef {
  constructor(map, index) {
    this.map_1 = map;
    this.index_1 = index;
    this.expectedModCount_1 = this.map_1.modCount_1;
  }
  get_key_18j28a_k$() {
    InternalHashMap$EntryRef$checkForComodification(this);
    return this.map_1.keysArray_1[this.index_1];
  }
  get_value_j01efc_k$() {
    InternalHashMap$EntryRef$checkForComodification(this);
    return ensureNotNull(this.map_1.valuesArray_1)[this.index_1];
  }
  equals(other) {
    var tmp;
    var tmp_0;
    if (!(other == null) && isInterface(other, Map$Entry)) {
      tmp_0 = equals(other.get_key_18j28a_k$(), this.get_key_18j28a_k$());
    } else {
      tmp_0 = false;
    }
    if (tmp_0) {
      tmp = equals(other.get_value_j01efc_k$(), this.get_value_j01efc_k$());
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    // Inline function 'kotlin.hashCode' call
    var tmp0_safe_receiver = this.get_key_18j28a_k$();
    var tmp1_elvis_lhs = tmp0_safe_receiver == null ? null : hashCode(tmp0_safe_receiver);
    var tmp = tmp1_elvis_lhs == null ? 0 : tmp1_elvis_lhs;
    // Inline function 'kotlin.hashCode' call
    var tmp0_safe_receiver_0 = this.get_value_j01efc_k$();
    var tmp1_elvis_lhs_0 = tmp0_safe_receiver_0 == null ? null : hashCode(tmp0_safe_receiver_0);
    return tmp ^ (tmp1_elvis_lhs_0 == null ? 0 : tmp1_elvis_lhs_0);
  }
  toString() {
    return toString_0(this.get_key_18j28a_k$()) + '=' + toString_0(this.get_value_j01efc_k$());
  }
}
class InternalMap {}
function containsAllEntries(m) {
  var tmp$ret$0;
  $l$block_0: {
    // Inline function 'kotlin.collections.all' call
    var tmp;
    if (isInterface(m, Collection)) {
      tmp = m.isEmpty_y1axqb_k$();
    } else {
      tmp = false;
    }
    if (tmp) {
      tmp$ret$0 = true;
      break $l$block_0;
    }
    var _iterator__ex2g4s = m.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      // Inline function 'kotlin.js.unsafeCast' call
      // Inline function 'kotlin.js.asDynamic' call
      var entry = element;
      var tmp_0;
      if (!(entry == null) && isInterface(entry, Map$Entry)) {
        tmp_0 = this.containsOtherEntry_yvdc55_k$(entry);
      } else {
        tmp_0 = false;
      }
      if (!tmp_0) {
        tmp$ret$0 = false;
        break $l$block_0;
      }
    }
    tmp$ret$0 = true;
  }
  return tmp$ret$0;
}
class InternalHashMap {
  constructor(keysArray, valuesArray, presenceArray, hashArray, maxProbeDistance, length) {
    return new.target.new_kotlin_collections_InternalHashMap_xusumo_k$(keysArray, valuesArray, presenceArray, hashArray, maxProbeDistance, length);
  }
  static new_kotlin_collections_InternalHashMap_xusumo_k$(keysArray, valuesArray, presenceArray, hashArray, maxProbeDistance, length) {
    var $this = createThis(this);
    $this.keysArray_1 = keysArray;
    $this.valuesArray_1 = valuesArray;
    $this.presenceArray_1 = presenceArray;
    $this.hashArray_1 = hashArray;
    $this.maxProbeDistance_1 = maxProbeDistance;
    $this.length_1 = length;
    $this.hashShift_1 = InternalHashMap$Companion$computeShift(InternalHashMap$Companion$instance, InternalHashMap$_get_hashSize__jh291t($this));
    $this.modCount_1 = 0;
    $this._size_1 = 0;
    $this.isReadOnly_1 = false;
    return $this;
  }
  get_size_woubt6_k$() {
    return this._size_1;
  }
  static new_kotlin_collections_InternalHashMap_iefrky_k$() {
    return this.new_kotlin_collections_InternalHashMap_jnbws6_k$(8);
  }
  static new_kotlin_collections_InternalHashMap_jnbws6_k$(initialCapacity) {
    return this.new_kotlin_collections_InternalHashMap_xusumo_k$(arrayOfUninitializedElements(initialCapacity), null, new Int32Array(initialCapacity), new Int32Array(InternalHashMap$Companion$computeHashSize(InternalHashMap$Companion$instance, initialCapacity)), 2, 0);
  }
  static new_kotlin_collections_InternalHashMap_c4hmjh_k$(original) {
    var $this = this.new_kotlin_collections_InternalHashMap_jnbws6_k$(original.get_size_woubt6_k$());
    $this.putAll_wgg6cj_k$(original);
    return $this;
  }
  static new_kotlin_collections_InternalHashMap_uj162q_k$(initialCapacity, loadFactor) {
    var $this = this.new_kotlin_collections_InternalHashMap_jnbws6_k$(initialCapacity);
    // Inline function 'kotlin.require' call
    if (!(loadFactor > 0)) {
      var message = 'Non-positive load factor: ' + loadFactor;
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
    }
    return $this;
  }
  containsValue_yf2ykl_k$(value) {
    return InternalHashMap$findValue(this, value) >= 0;
  }
  get_wei43m_k$(key) {
    var index = InternalHashMap$findKey(this, key);
    if (index < 0)
      return null;
    return ensureNotNull(this.valuesArray_1)[index];
  }
  contains_vbgn2f_k$(key) {
    return InternalHashMap$findKey(this, key) >= 0;
  }
  put_4fpzoq_k$(key, value) {
    var index = InternalHashMap$addKey(this, key);
    var valuesArray = InternalHashMap$allocateValuesArray(this);
    if (index < 0) {
      var oldValue = valuesArray[(-index | 0) - 1 | 0];
      valuesArray[(-index | 0) - 1 | 0] = value;
      return oldValue;
    } else {
      valuesArray[index] = value;
      return null;
    }
  }
  putAll_wgg6cj_k$(from) {
    this.checkIsMutable_h5js84_k$();
    InternalHashMap$putAllEntries(this, from.get_entries_p20ztl_k$());
  }
  equals(other) {
    var tmp;
    if (other === this) {
      tmp = true;
    } else {
      var tmp_0;
      if (!(other == null) && isInterface(other, KtMap)) {
        tmp_0 = InternalHashMap$contentEquals(this, other);
      } else {
        tmp_0 = false;
      }
      tmp = tmp_0;
    }
    return tmp;
  }
  hashCode() {
    var result = 0;
    var it = this.entriesIterator_or017i_k$();
    while (it.hasNext_bitz1p_k$()) {
      result = result + it.nextHashCode_b13whm_k$() | 0;
    }
    return result;
  }
  toString() {
    var sb = StringBuilder.new_kotlin_text_StringBuilder_wcb3z_k$(2 + imul_0(this._size_1, 3) | 0);
    sb.append_22ad7x_k$('{');
    var i = 0;
    var it = this.entriesIterator_or017i_k$();
    while (it.hasNext_bitz1p_k$()) {
      if (i > 0) {
        sb.append_22ad7x_k$(', ');
      }
      it.nextAppendString_konuli_k$(sb);
      i = i + 1 | 0;
    }
    sb.append_22ad7x_k$('}');
    return sb.toString();
  }
  checkIsMutable_h5js84_k$() {
    if (this.isReadOnly_1)
      throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$();
  }
  containsEntry_jg6xfi_k$(entry) {
    var index = InternalHashMap$findKey(this, entry.get_key_18j28a_k$());
    if (index < 0)
      return false;
    return equals(ensureNotNull(this.valuesArray_1)[index], entry.get_value_j01efc_k$());
  }
  containsOtherEntry_yvdc55_k$(entry) {
    return this.containsEntry_jg6xfi_k$(isInterface(entry, Map$Entry) ? entry : THROW_CCE());
  }
  keysIterator_mjslfm_k$() {
    return new InternalHashMap$KeysItr(this);
  }
  valuesIterator_3ptos0_k$() {
    return new InternalHashMap$ValuesItr(this);
  }
  entriesIterator_or017i_k$() {
    return new InternalHashMap$EntriesItr(this);
  }
}
class LinkedHashMap extends HashMap {
  static new_kotlin_collections_LinkedHashMap_ga0any_k$() {
    var $this = this.new_kotlin_collections_HashMap_2a5kxx_k$();
    LinkedHashMap$init_kotlin_collections_LinkedHashMap($this);
    return $this;
  }
  static new_kotlin_collections_LinkedHashMap_31p40q_k$(initialCapacity) {
    var $this = this.new_kotlin_collections_HashMap_5ewlp_k$(initialCapacity);
    LinkedHashMap$init_kotlin_collections_LinkedHashMap($this);
    return $this;
  }
  static new_kotlin_collections_LinkedHashMap_40dkn3_k$(original) {
    var $this = this.new_kotlin_collections_HashMap_gc38m_k$(original);
    LinkedHashMap$init_kotlin_collections_LinkedHashMap($this);
    return $this;
  }
  checkIsMutable_jn1ih0_k$() {
    return this.internalMap_1.checkIsMutable_h5js84_k$();
  }
}
class LinkedHashSet extends HashSet {
  static new_kotlin_collections_LinkedHashSet_ahyf7j_k$() {
    var $this = this.new_kotlin_collections_HashSet_ovxcsm_k$();
    LinkedHashSet$init_kotlin_collections_LinkedHashSet($this);
    return $this;
  }
  static new_kotlin_collections_LinkedHashSet_2u8q9r_k$(elements) {
    var $this = this.new_kotlin_collections_HashSet_4fs03s_k$(elements);
    LinkedHashSet$init_kotlin_collections_LinkedHashSet($this);
    return $this;
  }
  static new_kotlin_collections_LinkedHashSet_iws7q9_k$(initialCapacity, loadFactor) {
    var $this = this.new_kotlin_collections_HashSet_uopk62_k$(initialCapacity, loadFactor);
    LinkedHashSet$init_kotlin_collections_LinkedHashSet($this);
    return $this;
  }
  static new_kotlin_collections_LinkedHashSet_wmub5z_k$(initialCapacity) {
    return this.new_kotlin_collections_LinkedHashSet_iws7q9_k$(initialCapacity, 1.0);
  }
  checkIsMutable_jn1ih0_k$() {
    return this.internalMap_1.checkIsMutable_h5js84_k$();
  }
}
class NoWhenBranchMatchedException extends RuntimeException {
  static new_kotlin_NoWhenBranchMatchedException_9ooqm1_k$() {
    var $this = this.new_kotlin_RuntimeException_29f9zq_k$();
    NoWhenBranchMatchedException$init_kotlin_NoWhenBranchMatchedException($this);
    return $this;
  }
  static new_kotlin_NoWhenBranchMatchedException_j2u9j4_k$(message) {
    var $this = this.new_kotlin_RuntimeException_xu1s8h_k$(message);
    NoWhenBranchMatchedException$init_kotlin_NoWhenBranchMatchedException($this);
    return $this;
  }
}
class AssertionError extends Error_0 {
  static new_kotlin_AssertionError_h2eae3_k$() {
    var $this = this.new_kotlin_Error_8ce653_k$();
    AssertionError$init_kotlin_AssertionError($this);
    return $this;
  }
  static new_kotlin_AssertionError_kql36u_k$(message) {
    var tmp = message == null ? null : toString_1(message);
    var $this = this.new_kotlin_Error_aez7v8_k$(tmp, message instanceof Error ? message : null);
    AssertionError$init_kotlin_AssertionError($this);
    return $this;
  }
}
class KClass {}
class KClassImpl {
  equals(other) {
    var tmp;
    if (other instanceof NothingKClassImpl) {
      tmp = false;
    } else {
      if (other instanceof KClassImpl) {
        tmp = (equals(this.get_jClass_i6cf5d_k$(), other.get_jClass_i6cf5d_k$()) && this.get_simpleName_r6f8py_k$() == other.get_simpleName_r6f8py_k$());
      } else {
        tmp = false;
      }
    }
    return tmp;
  }
  hashCode() {
    var tmp0_safe_receiver = this.get_simpleName_r6f8py_k$();
    var tmp1_elvis_lhs = tmp0_safe_receiver == null ? null : getStringHashCode(tmp0_safe_receiver);
    return tmp1_elvis_lhs == null ? 0 : tmp1_elvis_lhs;
  }
  toString() {
    return 'class ' + this.get_simpleName_r6f8py_k$();
  }
}
class NothingKClassImpl extends KClassImpl {
  constructor() {
    NothingKClassImpl$instance = null;
    super();
    NothingKClassImpl$instance = this;
    this.simpleName_1 = 'Nothing';
  }
  get_simpleName_r6f8py_k$() {
    return this.simpleName_1;
  }
  get_jClass_i6cf5d_k$() {
    throw UnsupportedOperationException.new_kotlin_UnsupportedOperationException_chzcdl_k$("There's no native JS class for Nothing type");
  }
  equals(other) {
    return other === this;
  }
  hashCode() {
    return 0;
  }
}
class PrimitiveKClassImpl extends KClassImpl {
  constructor(jClass, simpleName, isInstanceFunction) {
    super();
    this.jClass_1 = jClass;
    this.simpleName_1 = simpleName;
    this.isInstanceFunction_1 = isInstanceFunction;
  }
  get_jClass_i6cf5d_k$() {
    return this.jClass_1;
  }
  get_simpleName_r6f8py_k$() {
    return this.simpleName_1;
  }
}
class SimpleKClassImpl extends KClassImpl {
  constructor(jClass) {
    super();
    this.jClass_1 = jClass;
    // Inline function 'kotlin.js.asDynamic' call
    var tmp0_safe_receiver = this.jClass_1.$metadata$;
    // Inline function 'kotlin.js.unsafeCast' call
    this.simpleName_1 = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.simpleName;
  }
  get_jClass_i6cf5d_k$() {
    return this.jClass_1;
  }
  get_simpleName_r6f8py_k$() {
    return this.simpleName_1;
  }
}
class PrimitiveClasses {
  constructor() {
    PrimitiveClasses$instance = this;
    var tmp = Object;
    this.anyClass = new PrimitiveKClassImpl(tmp, 'Any', PrimitiveClasses$PrimitiveClasses$anyClass$lambda);
    var tmp_0 = Number;
    this.numberClass = new PrimitiveKClassImpl(tmp_0, 'Number', PrimitiveClasses$PrimitiveClasses$numberClass$lambda);
    this.nothingClass = NothingKClassImpl$getInstance();
    var tmp_1 = Boolean;
    this.booleanClass = new PrimitiveKClassImpl(tmp_1, 'Boolean', PrimitiveClasses$PrimitiveClasses$booleanClass$lambda);
    var tmp_2 = Number;
    this.byteClass = new PrimitiveKClassImpl(tmp_2, 'Byte', PrimitiveClasses$PrimitiveClasses$byteClass$lambda);
    var tmp_3 = Number;
    this.shortClass = new PrimitiveKClassImpl(tmp_3, 'Short', PrimitiveClasses$PrimitiveClasses$shortClass$lambda);
    var tmp_4 = Number;
    this.intClass = new PrimitiveKClassImpl(tmp_4, 'Int', PrimitiveClasses$PrimitiveClasses$intClass$lambda);
    var tmp_5 = BigInt;
    this.longClass = new PrimitiveKClassImpl(tmp_5, 'Long', PrimitiveClasses$PrimitiveClasses$longClass$lambda);
    var tmp_6 = Number;
    this.floatClass = new PrimitiveKClassImpl(tmp_6, 'Float', PrimitiveClasses$PrimitiveClasses$floatClass$lambda);
    var tmp_7 = Number;
    this.doubleClass = new PrimitiveKClassImpl(tmp_7, 'Double', PrimitiveClasses$PrimitiveClasses$doubleClass$lambda);
    var tmp_8 = Array;
    this.arrayClass = new PrimitiveKClassImpl(tmp_8, 'Array', PrimitiveClasses$PrimitiveClasses$arrayClass$lambda);
    var tmp_9 = String;
    this.stringClass = new PrimitiveKClassImpl(tmp_9, 'String', PrimitiveClasses$PrimitiveClasses$stringClass$lambda);
    var tmp_10 = Error;
    this.throwableClass = new PrimitiveKClassImpl(tmp_10, 'Throwable', PrimitiveClasses$PrimitiveClasses$throwableClass$lambda);
    var tmp_11 = Array;
    this.booleanArrayClass = new PrimitiveKClassImpl(tmp_11, 'BooleanArray', PrimitiveClasses$PrimitiveClasses$booleanArrayClass$lambda);
    var tmp_12 = Uint16Array;
    this.charArrayClass = new PrimitiveKClassImpl(tmp_12, 'CharArray', PrimitiveClasses$PrimitiveClasses$charArrayClass$lambda);
    var tmp_13 = Int8Array;
    this.byteArrayClass = new PrimitiveKClassImpl(tmp_13, 'ByteArray', PrimitiveClasses$PrimitiveClasses$byteArrayClass$lambda);
    var tmp_14 = Int16Array;
    this.shortArrayClass = new PrimitiveKClassImpl(tmp_14, 'ShortArray', PrimitiveClasses$PrimitiveClasses$shortArrayClass$lambda);
    var tmp_15 = Int32Array;
    this.intArrayClass = new PrimitiveKClassImpl(tmp_15, 'IntArray', PrimitiveClasses$PrimitiveClasses$intArrayClass$lambda);
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    var tmp_16 = typeof BigInt === 'undefined' ? VOID : BigInt;
    this.bigIntClass = new PrimitiveKClassImpl(tmp_16, 'BigInt', PrimitiveClasses$PrimitiveClasses$bigintClass$lambda);
    var tmp_17 = BigInt64Array;
    this.longArrayClass = new PrimitiveKClassImpl(tmp_17, 'LongArray', PrimitiveClasses$PrimitiveClasses$longArrayClass$lambda);
    var tmp_18 = Float32Array;
    this.floatArrayClass = new PrimitiveKClassImpl(tmp_18, 'FloatArray', PrimitiveClasses$PrimitiveClasses$floatArrayClass$lambda);
    var tmp_19 = Float64Array;
    this.doubleArrayClass = new PrimitiveKClassImpl(tmp_19, 'DoubleArray', PrimitiveClasses$PrimitiveClasses$doubleArrayClass$lambda);
  }
  get_anyClass_x0jl4l_k$() {
    return this.anyClass;
  }
  get_numberClass_pnym9y_k$() {
    return this.numberClass;
  }
  get_nothingClass_7ivpcc_k$() {
    return this.nothingClass;
  }
  get_booleanClass_d285fr_k$() {
    return this.booleanClass;
  }
  get_byteClass_pu7s61_k$() {
    return this.byteClass;
  }
  get_shortClass_5ajsv9_k$() {
    return this.shortClass;
  }
  get_intClass_mw4y9a_k$() {
    return this.intClass;
  }
  get_longClass_a79cj7_k$() {
    return this.longClass;
  }
  get_floatClass_xlwq2t_k$() {
    return this.floatClass;
  }
  get_doubleClass_dahzcy_k$() {
    return this.doubleClass;
  }
  get_arrayClass_udg0fc_k$() {
    return this.arrayClass;
  }
  get_stringClass_bik2gy_k$() {
    return this.stringClass;
  }
  get_throwableClass_ee1a8x_k$() {
    return this.throwableClass;
  }
  get_booleanArrayClass_lnbwea_k$() {
    return this.booleanArrayClass;
  }
  get_charArrayClass_7lhfoe_k$() {
    return this.charArrayClass;
  }
  get_byteArrayClass_57my8g_k$() {
    return this.byteArrayClass;
  }
  get_shortArrayClass_c1p7wy_k$() {
    return this.shortArrayClass;
  }
  get_intArrayClass_h44pbv_k$() {
    return this.intArrayClass;
  }
  get_bigIntClass_d3z5a8_k$() {
    return this.bigIntClass;
  }
  get_longArrayClass_v379a4_k$() {
    return this.longArrayClass;
  }
  get_floatArrayClass_qngmha_k$() {
    return this.floatArrayClass;
  }
  get_doubleArrayClass_84hee1_k$() {
    return this.doubleArrayClass;
  }
  functionClass(arity) {
    var tmp0_elvis_lhs = get_functionClasses()[arity];
    var tmp;
    if (tmp0_elvis_lhs == null) {
      // Inline function 'kotlin.run' call
      // Inline function 'kotlin.js.unsafeCast' call
      // Inline function 'kotlin.js.asDynamic' call
      var tmp_0 = Function;
      var tmp_1 = 'Function' + arity;
      var result = new PrimitiveKClassImpl(tmp_0, tmp_1, PrimitiveClasses$PrimitiveClasses$functionClass$lambda(arity));
      // Inline function 'kotlin.js.asDynamic' call
      get_functionClasses()[arity] = result;
      tmp = result;
    } else {
      tmp = tmp0_elvis_lhs;
    }
    return tmp;
  }
}
class StringBuilder {
  constructor(content) {
    return new.target.new_kotlin_text_StringBuilder_7at1nh_k$(content);
  }
  static new_kotlin_text_StringBuilder_7at1nh_k$(content) {
    var $this = createThis(this);
    $this.string_1 = content;
    return $this;
  }
  static new_kotlin_text_StringBuilder_wcb3z_k$(capacity) {
    return this.new_kotlin_text_StringBuilder_u46mrb_k$();
  }
  static new_kotlin_text_StringBuilder_u46mrb_k$() {
    return this.new_kotlin_text_StringBuilder_7at1nh_k$('');
  }
  get_length_g42xv3_k$() {
    // Inline function 'kotlin.js.asDynamic' call
    return this.string_1.length;
  }
  get_kdzpvg_k$(index) {
    // Inline function 'kotlin.text.getOrElse' call
    var this_0 = this.string_1;
    var tmp;
    if (0 <= index ? index <= (charSequenceLength(this_0) - 1 | 0) : false) {
      tmp = charSequenceGet(this_0, index);
    } else {
      throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$('index: ' + index + ', length: ' + this.get_length_g42xv3_k$() + '}');
    }
    return tmp;
  }
  subSequence_hm5hnj_k$(startIndex, endIndex) {
    return substring_0(this.string_1, startIndex, endIndex);
  }
  append_t84oo1_k$(value) {
    this.string_1 = this.string_1 + toString(value);
    return this;
  }
  append_jgojdo_k$(value) {
    this.string_1 = this.string_1 + toString_0(value);
    return this;
  }
  append_t8pm91_k$(value) {
    this.string_1 = this.string_1 + toString_0(value);
    return this;
  }
  append_uppzia_k$(value) {
    return this.append_22ad7x_k$(value.toString());
  }
  append_nba67c_k$(value) {
    return this.append_22ad7x_k$(value.toString());
  }
  append_22ad7x_k$(value) {
    this.string_1 = this.string_1 + (value == null ? 'null' : value);
    return this;
  }
  insert_fk2kg4_k$(index, value) {
    AbstractList$Companion$instance.checkPositionIndex_w4k0on_k$(index, this.get_length_g42xv3_k$());
    this.string_1 = substring_0(this.string_1, 0, index) + toString(value) + substring(this.string_1, index);
    return this;
  }
  toString() {
    return this.string_1;
  }
  deleteAt_mq1vvq_k$(index) {
    AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, this.get_length_g42xv3_k$());
    this.string_1 = substring_0(this.string_1, 0, index) + substring(this.string_1, index + 1 | 0);
    return this;
  }
  appendRange_arc5oa_k$(value, startIndex, endIndex) {
    var stringCsq = toString_1(value);
    AbstractList$Companion$instance.checkBoundsIndexes_tsopv1_k$(startIndex, endIndex, stringCsq.length);
    this.string_1 = this.string_1 + substring_0(stringCsq, startIndex, endIndex);
    return this;
  }
}
class sam$kotlin_Comparator$0 {
  constructor(function_0) {
    this.function_1 = function_0;
  }
  compare_bczr_k$(a, b) {
    return this.function_1(a, b);
  }
  compare(a, b) {
    return this.compare_bczr_k$(a, b);
  }
  getFunctionDelegate_jtodtf_k$() {
    return this.function_1;
  }
  equals(other) {
    var tmp;
    if (!(other == null) && isInterface(other, Comparator)) {
      var tmp_0;
      if (!(other == null) && isInterface(other, FunctionAdapter)) {
        tmp_0 = equals(this.getFunctionDelegate_jtodtf_k$(), other.getFunctionDelegate_jtodtf_k$());
      } else {
        tmp_0 = false;
      }
      tmp = tmp_0;
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return hashCode(this.getFunctionDelegate_jtodtf_k$());
  }
}
class DurationUnit extends Enum {
  constructor(name, ordinal, scale) {
    super(name, ordinal);
    this.scale_1 = scale;
  }
}
class MonotonicTimeSource {
  constructor() {
    MonotonicTimeSource$instance = this;
    // Inline function 'kotlin.run' call
    var isNode = typeof process !== 'undefined' && process.versions && !!process.versions.node;
    var tmp;
    if (isNode) {
      // Inline function 'kotlin.js.unsafeCast' call
      var tmp$ret$2 = process;
      tmp = new HrTimeSource(tmp$ret$2);
    } else {
      // Inline function 'kotlin.js.unsafeCast' call
      var tmp0_safe_receiver = typeof self !== 'undefined' ? self : globalThis;
      var tmp1_safe_receiver = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.performance;
      var tmp_0;
      if (tmp1_safe_receiver == null) {
        tmp_0 = null;
      } else {
        // Inline function 'kotlin.let' call
        tmp_0 = new PerformanceTimeSource(tmp1_safe_receiver);
      }
      var tmp2_elvis_lhs = tmp_0;
      tmp = tmp2_elvis_lhs == null ? DateNowTimeSource$instance : tmp2_elvis_lhs;
    }
    this.actualSource_1 = tmp;
  }
  markNow_ns2ype_k$() {
    return this.actualSource_1.markNow_ns2ype_k$();
  }
  markNow_dvnky1_k$() {
    return new TimeSource$Monotonic$ValueTimeMark(this.markNow_ns2ype_k$());
  }
  elapsedFrom_6e5kl0_k$(timeMark) {
    return this.actualSource_1.elapsedFrom_6e5kl0_k$(timeMark);
  }
  differenceBetween_jd3lpt_k$(one, another) {
    return this.actualSource_1.differenceBetween_jd3lpt_k$(one, another);
  }
}
class HrTimeSource$Reading {
  constructor(components) {
    this.components_1 = components;
  }
  equals(other) {
    var tmp;
    if (other instanceof HrTimeSource$Reading) {
      tmp = contentEquals(this.components_1, other.components_1);
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return contentHashCode(this.components_1);
  }
  toString() {
    return contentToString(this.components_1);
  }
}
class HrTimeSource {
  constructor(process) {
    this.process_1 = process;
  }
  markNow_ns2ype_k$() {
    return TimeSource$Monotonic$ValueTimeMark$__init__impl__3d0q0g(new HrTimeSource$Reading(this.process_1.hrtime()));
  }
  markNow_dvnky1_k$() {
    return new TimeSource$Monotonic$ValueTimeMark(this.markNow_ns2ype_k$());
  }
  elapsedFrom_6e5kl0_k$(timeMark) {
    var tmp = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(timeMark);
    // Inline function 'kotlin.let' call
    var destruct = this.process_1.hrtime((tmp instanceof HrTimeSource$Reading ? tmp : THROW_CCE()).components_1);
    // Inline function 'kotlin.collections.component1' call
    var seconds = destruct[0];
    // Inline function 'kotlin.collections.component2' call
    var nanos = destruct[1];
    return Duration$plus_impl_49wltv(toDuration(seconds, DurationUnit$SECONDS$getInstance()), toDuration(nanos, DurationUnit$NANOSECONDS$getInstance()));
  }
  differenceBetween_jd3lpt_k$(one, another) {
    var tmp = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(one);
    var _destruct__k2r9zo = tmp instanceof HrTimeSource$Reading ? tmp : THROW_CCE();
    // Inline function 'kotlin.time.HrTimeSource$Reading.component1' call
    // Inline function 'kotlin.collections.component1' call
    var s1 = _destruct__k2r9zo.components_1[0];
    // Inline function 'kotlin.time.HrTimeSource$Reading.component2' call
    // Inline function 'kotlin.collections.component2' call
    var n1 = _destruct__k2r9zo.components_1[1];
    var tmp_0 = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(another);
    var _destruct__k2r9zo_0 = tmp_0 instanceof HrTimeSource$Reading ? tmp_0 : THROW_CCE();
    // Inline function 'kotlin.time.HrTimeSource$Reading.component1' call
    // Inline function 'kotlin.collections.component1' call
    var s2 = _destruct__k2r9zo_0.components_1[0];
    // Inline function 'kotlin.time.HrTimeSource$Reading.component2' call
    // Inline function 'kotlin.collections.component2' call
    var n2 = _destruct__k2r9zo_0.components_1[1];
    return Duration$plus_impl_49wltv(s1 === s2 && n1 === n2 ? Duration$Companion$getInstance().ZERO_1 : toDuration(s1 - s2, DurationUnit$SECONDS$getInstance()), toDuration(n1 - n2, DurationUnit$NANOSECONDS$getInstance()));
  }
  toString() {
    return 'TimeSource(process.hrtime())';
  }
}
class PerformanceTimeSource {
  constructor(performance) {
    this.performance_1 = performance;
  }
  markNow_ns2ype_k$() {
    return TimeSource$Monotonic$ValueTimeMark$__init__impl__3d0q0g(PerformanceTimeSource$read(this));
  }
  markNow_dvnky1_k$() {
    return new TimeSource$Monotonic$ValueTimeMark(this.markNow_ns2ype_k$());
  }
  elapsedFrom_6e5kl0_k$(timeMark) {
    Duration$Companion$getInstance();
    var tmp = PerformanceTimeSource$read(this);
    var tmp_0 = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(timeMark);
    // Inline function 'kotlin.time.Duration$Companion.milliseconds' call
    var this_0 = tmp - (typeof tmp_0 === 'number' ? tmp_0 : THROW_CCE());
    return toDuration(this_0, DurationUnit$MILLISECONDS$getInstance());
  }
  differenceBetween_jd3lpt_k$(one, another) {
    var tmp = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(one);
    var ms1 = typeof tmp === 'number' ? tmp : THROW_CCE();
    var tmp_0 = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(another);
    var ms2 = typeof tmp_0 === 'number' ? tmp_0 : THROW_CCE();
    var tmp_1;
    if (ms1 === ms2) {
      tmp_1 = Duration$Companion$getInstance().ZERO_1;
    } else {
      Duration$Companion$getInstance();
      // Inline function 'kotlin.time.Duration$Companion.milliseconds' call
      var this_0 = ms1 - ms2;
      tmp_1 = toDuration(this_0, DurationUnit$MILLISECONDS$getInstance());
    }
    return tmp_1;
  }
  toString() {
    return 'TimeSource(self.performance.now())';
  }
}
class DateNowTimeSource {
  markNow_ns2ype_k$() {
    return TimeSource$Monotonic$ValueTimeMark$__init__impl__3d0q0g(DateNowTimeSource$read(this));
  }
  markNow_dvnky1_k$() {
    return new TimeSource$Monotonic$ValueTimeMark(this.markNow_ns2ype_k$());
  }
  elapsedFrom_6e5kl0_k$(timeMark) {
    Duration$Companion$getInstance();
    var tmp = DateNowTimeSource$read(this);
    var tmp_0 = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(timeMark);
    // Inline function 'kotlin.time.Duration$Companion.milliseconds' call
    var this_0 = tmp - (typeof tmp_0 === 'number' ? tmp_0 : THROW_CCE());
    return toDuration(this_0, DurationUnit$MILLISECONDS$getInstance());
  }
  differenceBetween_jd3lpt_k$(one, another) {
    var tmp = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(one);
    var ms1 = typeof tmp === 'number' ? tmp : THROW_CCE();
    var tmp_0 = TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh(another);
    var ms2 = typeof tmp_0 === 'number' ? tmp_0 : THROW_CCE();
    var tmp_1;
    if (ms1 === ms2) {
      tmp_1 = Duration$Companion$getInstance().ZERO_1;
    } else {
      Duration$Companion$getInstance();
      // Inline function 'kotlin.time.Duration$Companion.milliseconds' call
      var this_0 = ms1 - ms2;
      tmp_1 = toDuration(this_0, DurationUnit$MILLISECONDS$getInstance());
    }
    return tmp_1;
  }
  toString() {
    return 'TimeSource(Date.now())';
  }
}
class AbstractList$IteratorImpl {
  constructor($outer) {
    this.$this_1 = $outer;
    this.index_1 = 0;
  }
  hasNext_bitz1p_k$() {
    return this.index_1 < this.$this_1.get_size_woubt6_k$();
  }
  next_20eer_k$() {
    if (!this.hasNext_bitz1p_k$())
      throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
    var _unary__edvuaz = this.index_1;
    this.index_1 = _unary__edvuaz + 1 | 0;
    return this.$this_1.get_c1px32_k$(_unary__edvuaz);
  }
}
class AbstractList$Companion {
  constructor() {
    this.maxArraySize_1 = 2147483639;
  }
  checkElementIndex_s0yg86_k$(index, size) {
    if (index < 0 || index >= size) {
      throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$('index: ' + index + ', size: ' + size);
    }
  }
  checkPositionIndex_w4k0on_k$(index, size) {
    if (index < 0 || index > size) {
      throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$('index: ' + index + ', size: ' + size);
    }
  }
  checkRangeIndexes_mmy49x_k$(fromIndex, toIndex, size) {
    if (fromIndex < 0 || toIndex > size) {
      throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$('fromIndex: ' + fromIndex + ', toIndex: ' + toIndex + ', size: ' + size);
    }
    if (fromIndex > toIndex) {
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('fromIndex: ' + fromIndex + ' > toIndex: ' + toIndex);
    }
  }
  checkBoundsIndexes_tsopv1_k$(startIndex, endIndex, size) {
    if (startIndex < 0 || endIndex > size) {
      throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$('startIndex: ' + startIndex + ', endIndex: ' + endIndex + ', size: ' + size);
    }
    if (startIndex > endIndex) {
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('startIndex: ' + startIndex + ' > endIndex: ' + endIndex);
    }
  }
  newCapacity_k5ozfy_k$(oldCapacity, minCapacity) {
    var newCapacity = oldCapacity + (oldCapacity >> 1) | 0;
    if ((newCapacity - minCapacity | 0) < 0)
      newCapacity = minCapacity;
    if ((newCapacity - 2147483639 | 0) > 0)
      newCapacity = minCapacity > 2147483639 ? 2147483647 : 2147483639;
    return newCapacity;
  }
  orderedHashCode_bw6kwp_k$(c) {
    var hashCode_0 = 1;
    var _iterator__ex2g4s = c.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var e = _iterator__ex2g4s.next_20eer_k$();
      var tmp1_elvis_lhs = e == null ? null : hashCode(e);
      hashCode_0 = imul_0(31, hashCode_0) + (tmp1_elvis_lhs == null ? 0 : tmp1_elvis_lhs) | 0;
    }
    return hashCode_0;
  }
  orderedEquals_u132tq_k$(c, other) {
    if (!(c.get_size_woubt6_k$() === other.get_size_woubt6_k$()))
      return false;
    var otherIterator = other.iterator_jk1svi_k$();
    var _iterator__ex2g4s = c.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var elem = _iterator__ex2g4s.next_20eer_k$();
      var elemOther = otherIterator.next_20eer_k$();
      if (!equals(elem, elemOther)) {
        return false;
      }
    }
    return true;
  }
}
class AbstractList extends AbstractCollection {
  static new_kotlin_collections_AbstractList_ccp2qg_k$() {
    return this.new_kotlin_collections_AbstractCollection_s1tlv0_k$();
  }
  iterator_jk1svi_k$() {
    return new AbstractList$IteratorImpl(this);
  }
  equals(other) {
    if (other === this)
      return true;
    if (!(!(other == null) && isInterface(other, KtList)))
      return false;
    return AbstractList$Companion$instance.orderedEquals_u132tq_k$(this, other);
  }
  hashCode() {
    return AbstractList$Companion$instance.orderedHashCode_bw6kwp_k$(this);
  }
}
class AbstractMap$keys$1$iterator$1 {
  constructor($entryIterator) {
    this.$entryIterator_1 = $entryIterator;
  }
  hasNext_bitz1p_k$() {
    return this.$entryIterator_1.hasNext_bitz1p_k$();
  }
  next_20eer_k$() {
    return this.$entryIterator_1.next_20eer_k$().get_key_18j28a_k$();
  }
}
class AbstractMap$Companion {}
class AbstractSet extends AbstractCollection {
  static new_kotlin_collections_AbstractSet_l10baj_k$($box) {
    return this.new_kotlin_collections_AbstractCollection_s1tlv0_k$($box);
  }
  equals(other) {
    if (other === this)
      return true;
    if (!(!(other == null) && isInterface(other, KtSet)))
      return false;
    return AbstractSet$Companion$instance.setEquals_mjzluv_k$(this, other);
  }
  hashCode() {
    return AbstractSet$Companion$instance.unorderedHashCode_usxzla_k$(this);
  }
}
class AbstractMap$keys$1 extends AbstractSet {
  constructor(this$0) {
    return new.target.new_kotlin_collections_AbstractMap__no_name_provided__tjdmmj_k$(this$0);
  }
  static new_kotlin_collections_AbstractMap__no_name_provided__tjdmmj_k$(this$0, $box) {
    if ($box === VOID)
      $box = {};
    $box.this$0__1 = this$0;
    return this.new_kotlin_collections_AbstractSet_l10baj_k$($box);
  }
  contains_vbgn2f_k$(element) {
    return this.this$0__1.containsKey_aw81wo_k$(element);
  }
  contains_aljjnj_k$(element) {
    if (!true)
      return false;
    return this.contains_vbgn2f_k$(element);
  }
  iterator_jk1svi_k$() {
    var entryIterator = this.this$0__1.get_entries_p20ztl_k$().iterator_jk1svi_k$();
    return new AbstractMap$keys$1$iterator$1(entryIterator);
  }
  get_size_woubt6_k$() {
    return this.this$0__1.get_size_woubt6_k$();
  }
}
class AbstractSet$Companion {
  unorderedHashCode_usxzla_k$(c) {
    var hashCode_0 = 0;
    var _iterator__ex2g4s = c.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      var tmp1_elvis_lhs = element == null ? null : hashCode(element);
      hashCode_0 = hashCode_0 + (tmp1_elvis_lhs == null ? 0 : tmp1_elvis_lhs) | 0;
    }
    return hashCode_0;
  }
  setEquals_mjzluv_k$(c, other) {
    if (!(c.get_size_woubt6_k$() === other.get_size_woubt6_k$()))
      return false;
    return c.containsAll_xk45fg_k$(other);
  }
}
class EmptyIterator {
  hasNext_bitz1p_k$() {
    return false;
  }
  next_20eer_k$() {
    throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
  }
}
class EmptyList {
  constructor() {
    this.serialVersionUID_1 = -7390468764508069838n;
  }
  equals(other) {
    var tmp;
    if (!(other == null) && isInterface(other, KtList)) {
      tmp = other.isEmpty_y1axqb_k$();
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return 1;
  }
  toString() {
    return '[]';
  }
  get_size_woubt6_k$() {
    return 0;
  }
  isEmpty_y1axqb_k$() {
    return true;
  }
  get_c1px32_k$(index) {
    throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$("Empty list doesn't contain element at index " + index + '.');
  }
  iterator_jk1svi_k$() {
    return EmptyIterator$instance;
  }
}
class EmptyMap {
  constructor() {
    this.serialVersionUID_1 = 8246714829545688274n;
  }
  equals(other) {
    var tmp;
    if (!(other == null) && isInterface(other, KtMap)) {
      tmp = other.isEmpty_y1axqb_k$();
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return 0;
  }
  toString() {
    return '{}';
  }
  get_size_woubt6_k$() {
    return 0;
  }
  isEmpty_y1axqb_k$() {
    return true;
  }
  containsKey_v2r3nj_k$(key) {
    return false;
  }
  containsKey_aw81wo_k$(key) {
    if (!true)
      return false;
    return this.containsKey_v2r3nj_k$(key);
  }
  get_eccq09_k$(key) {
    return null;
  }
  get_wei43m_k$(key) {
    if (!true)
      return null;
    return this.get_eccq09_k$(key);
  }
  get_entries_p20ztl_k$() {
    return EmptySet$instance;
  }
  get_keys_wop4xp_k$() {
    return EmptySet$instance;
  }
}
class IntIterator {
  next_20eer_k$() {
    return this.nextInt_ujorgc_k$();
  }
}
class EmptySet {
  constructor() {
    this.serialVersionUID_1 = 3406603774387020532n;
  }
  equals(other) {
    var tmp;
    if (!(other == null) && isInterface(other, KtSet)) {
      tmp = other.isEmpty_y1axqb_k$();
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return 0;
  }
  toString() {
    return '[]';
  }
  get_size_woubt6_k$() {
    return 0;
  }
  isEmpty_y1axqb_k$() {
    return true;
  }
  contains_a7ux40_k$(element) {
    return false;
  }
  contains_aljjnj_k$(element) {
    if (!false)
      return false;
    var tmp = ensureNotNull(element);
    var tmp_0;
    if (false) {
      tmp_0 = tmp;
    } else {
      tmp_0 = THROW_CCE();
    }
    return this.contains_a7ux40_k$(tmp_0);
  }
  containsAll_g2aw05_k$(elements) {
    return elements.isEmpty_y1axqb_k$();
  }
  containsAll_xk45fg_k$(elements) {
    return this.containsAll_g2aw05_k$(elements);
  }
  iterator_jk1svi_k$() {
    return EmptyIterator$instance;
  }
}
class EnumEntriesList extends AbstractList {
  constructor(entries) {
    return new.target.new_kotlin_enums_EnumEntriesList_dxc840_k$(entries);
  }
  static new_kotlin_enums_EnumEntriesList_dxc840_k$(entries) {
    EnumEntriesList$static_init();
    var $this = this.new_kotlin_collections_AbstractList_ccp2qg_k$();
    $this.entries_1 = entries;
    return $this;
  }
  get_size_woubt6_k$() {
    return this.entries_1.length;
  }
  get_c1px32_k$(index) {
    AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, this.entries_1.length);
    return this.entries_1[index];
  }
  contains_qvgeh3_k$(element) {
    if (element === null)
      return false;
    var target = getOrNull(this.entries_1, element.ordinal_1);
    return target === element;
  }
  contains_aljjnj_k$(element) {
    if (!(!(element == null) && element instanceof Enum))
      return false;
    var tmp = ensureNotNull(element);
    return this.contains_qvgeh3_k$(tmp instanceof Enum ? tmp : THROW_CCE());
  }
}
class Random {
  constructor() {
    return new.target.new_kotlin_random_Random_3b5oio_k$();
  }
  static new_kotlin_random_Random_3b5oio_k$() {
    Random$Default$getInstance();
    Random$static_init();
    return createThis(this);
  }
  nextInt_ujorgc_k$() {
    return this.nextBits_kty4bl_k$(32);
  }
  nextInt_kn2qxo_k$(until) {
    return this.nextInt_ak696k_k$(0, until);
  }
  nextInt_ak696k_k$(from, until) {
    checkRangeBounds(from, until);
    var n = until - from | 0;
    if (n > 0 || n === -2147483648) {
      var tmp;
      if ((n & (-n | 0)) === n) {
        var bitCount = fastLog2(n);
        tmp = this.nextBits_kty4bl_k$(bitCount);
      } else {
        var v;
        do {
          var bits = this.nextInt_ujorgc_k$() >>> 1 | 0;
          v = bits % n | 0;
        }
         while (((bits - v | 0) + (n - 1 | 0) | 0) < 0);
        tmp = v;
      }
      var rnd = tmp;
      return from + rnd | 0;
    } else {
      while (true) {
        var rnd_0 = this.nextInt_ujorgc_k$();
        if (from <= rnd_0 ? rnd_0 < until : false)
          return rnd_0;
      }
    }
  }
}
class Random$Default extends Random {
  constructor() {
    return new.target.new_kotlin_random_Random_Default_8g3dj6_k$();
  }
  static new_kotlin_random_Random_Default_8g3dj6_k$() {
    Random$Default$instance = null;
    var $this = this.new_kotlin_random_Random_3b5oio_k$();
    Random$Default$instance = $this;
    return $this;
  }
  nextBits_kty4bl_k$(bitCount) {
    return get_defaultRandom().nextBits_kty4bl_k$(bitCount);
  }
  nextInt_ujorgc_k$() {
    return get_defaultRandom().nextInt_ujorgc_k$();
  }
  nextInt_kn2qxo_k$(until) {
    return get_defaultRandom().nextInt_kn2qxo_k$(until);
  }
  nextInt_ak696k_k$(from, until) {
    return get_defaultRandom().nextInt_ak696k_k$(from, until);
  }
}
class XorWowRandom$Companion {
  constructor() {
    XorWowRandom$Companion$instance = this;
    this.serialVersionUID_1 = 0n;
  }
}
class XorWowRandom extends Random {
  constructor(x, y, z, w, v, addend) {
    return new.target.new_kotlin_random_XorWowRandom_rvl4kk_k$(x, y, z, w, v, addend);
  }
  static new_kotlin_random_XorWowRandom_rvl4kk_k$(x, y, z, w, v, addend) {
    XorWowRandom$Companion$getInstance();
    XorWowRandom$static_init();
    var $this = this.new_kotlin_random_Random_3b5oio_k$();
    $this.x_1 = x;
    $this.y_1 = y;
    $this.z_1 = z;
    $this.w_1 = w;
    $this.v_1 = v;
    $this.addend_1 = addend;
    XorWowRandom$checkInvariants($this);
    // Inline function 'kotlin.repeat' call
    var inductionVariable = 0;
    if (inductionVariable < 64)
      do {
        var index = inductionVariable;
        inductionVariable = inductionVariable + 1 | 0;
        $this.nextInt_ujorgc_k$();
      }
       while (inductionVariable < 64);
    return $this;
  }
  static new_kotlin_random_XorWowRandom_ms64yk_k$(seed1, seed2) {
    XorWowRandom$Companion$getInstance();
    XorWowRandom$static_init();
    return this.new_kotlin_random_XorWowRandom_rvl4kk_k$(seed1, seed2, 0, 0, ~seed1, seed1 << 10 ^ (seed2 >>> 4 | 0));
  }
  nextInt_ujorgc_k$() {
    var t = this.x_1;
    t = t ^ (t >>> 2 | 0);
    this.x_1 = this.y_1;
    this.y_1 = this.z_1;
    this.z_1 = this.w_1;
    var v0 = this.v_1;
    this.w_1 = v0;
    t = t ^ t << 1 ^ v0 ^ v0 << 4;
    this.v_1 = t;
    this.addend_1 = this.addend_1 + 362437 | 0;
    return t + this.addend_1 | 0;
  }
  nextBits_kty4bl_k$(bitCount) {
    return takeUpperBits(this.nextInt_ujorgc_k$(), bitCount);
  }
}
class IntRange$Companion {
  constructor() {
    IntRange$Companion$instance = this;
    this.EMPTY_1 = new IntRange(1, 0);
  }
}
class IntProgression {
  constructor(start, endInclusive, step) {
    if (step === 0)
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Step must be non-zero.');
    if (step === -2147483648)
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Step must be greater than Int.MIN_VALUE to avoid overflow on negation.');
    this.first_1 = start;
    this.last_1 = getProgressionLastElement(start, endInclusive, step);
    this.step_1 = step;
  }
  iterator_jk1svi_k$() {
    return new IntProgressionIterator(this.first_1, this.last_1, this.step_1);
  }
  isEmpty_y1axqb_k$() {
    return this.step_1 > 0 ? this.first_1 > this.last_1 : this.first_1 < this.last_1;
  }
  equals(other) {
    var tmp;
    if (other instanceof IntProgression) {
      tmp = this.isEmpty_y1axqb_k$() && other.isEmpty_y1axqb_k$() || (this.first_1 === other.first_1 && this.last_1 === other.last_1 && this.step_1 === other.step_1);
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return this.isEmpty_y1axqb_k$() ? -1 : imul_0(31, imul_0(31, this.first_1) + this.last_1 | 0) + this.step_1 | 0;
  }
  toString() {
    return this.step_1 > 0 ? '' + this.first_1 + '..' + this.last_1 + ' step ' + this.step_1 : '' + this.first_1 + ' downTo ' + this.last_1 + ' step ' + (-this.step_1 | 0);
  }
}
class IntRange extends IntProgression {
  constructor(start, endInclusive) {
    IntRange$Companion$getInstance();
    IntRange$static_init();
    super(start, endInclusive, 1);
  }
  isEmpty_y1axqb_k$() {
    return this.first_1 > this.last_1;
  }
  equals(other) {
    return super.equals(other);
  }
  hashCode() {
    return super.hashCode();
  }
  toString() {
    return '' + this.first_1 + '..' + this.last_1;
  }
}
class IntProgressionIterator extends IntIterator {
  constructor(first, last, step) {
    super();
    this.step_1 = step;
    this.finalElement_1 = last;
    this.hasNext_1 = this.step_1 > 0 ? first <= last : first >= last;
    this.next_1 = this.hasNext_1 ? first : this.finalElement_1;
  }
  hasNext_bitz1p_k$() {
    return this.hasNext_1;
  }
  nextInt_ujorgc_k$() {
    var value = this.next_1;
    if (value === this.finalElement_1) {
      if (!this.hasNext_1)
        throw NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$();
      this.hasNext_1 = false;
    } else {
      this.next_1 = this.next_1 + this.step_1 | 0;
    }
    return value;
  }
}
class IntProgression$Companion {}
class Clock$System {
  now_2cba_k$() {
    return systemClockNow();
  }
}
class Duration$Companion {
  constructor() {
    Duration$Companion$instance = this;
    this.ZERO_1 = Duration$__init__impl__o67ohd(0n);
    this.INFINITE_1 = durationOfMillis(4611686018427387903n);
    this.NEG_INFINITE_1 = durationOfMillis(-4611686018427387903n);
    this.INVALID_RAW_VALUE_1 = 9223372036854759646n;
    this.INVALID_1 = Duration$__init__impl__o67ohd(9223372036854759646n);
  }
  fromRawValue_4p1ekh_k$(rawValue) {
    // Inline function 'kotlin.apply' call
    var this_0 = new Duration(Duration$__init__impl__o67ohd(rawValue));
    var $this$apply = this_0.rawValue_1;
    // Inline function 'kotlin.time.durationAssertionsEnabled' call
    if (true) {
      if (Duration$isInNanos($this$apply)) {
        var containsArg = Duration$_get_value__3ekvbk($this$apply);
        if (!(-4611686018426999999n <= containsArg ? containsArg <= 4611686018426999999n : false))
          throw AssertionError.new_kotlin_AssertionError_kql36u_k$(Duration$_get_value__3ekvbk($this$apply).toString() + ' ns is out of nanoseconds range');
      } else {
        var tmp;
        // Inline function 'kotlin.time.isFiniteMillis' call
        var this_1 = Duration$_get_value__3ekvbk($this$apply);
        if (!(-4611686018427387903n < this_1 && this_1 < 4611686018427387903n)) {
          // Inline function 'kotlin.time.isInfiniteMillis' call
          var this_2 = Duration$_get_value__3ekvbk($this$apply);
          tmp = !(this_2 === 4611686018427387903n || this_2 === -4611686018427387903n);
        } else {
          tmp = false;
        }
        if (tmp)
          throw AssertionError.new_kotlin_AssertionError_kql36u_k$(Duration$_get_value__3ekvbk($this$apply).toString() + ' ms is out of milliseconds range');
        var containsArg_0 = Duration$_get_value__3ekvbk($this$apply);
        if (-4611686018426n <= containsArg_0 ? containsArg_0 <= 4611686018426n : false)
          throw AssertionError.new_kotlin_AssertionError_kql36u_k$(Duration$_get_value__3ekvbk($this$apply).toString() + ' ms is denormalized');
      }
    }
    return this_0.rawValue_1;
  }
}
class Duration {
  constructor(rawValue) {
    Duration$Companion$getInstance();
    this.rawValue_1 = rawValue;
  }
  compareTo_t7a7uh_k$(other) {
    return Duration$compareTo_impl_ftdocj(this.rawValue_1, other);
  }
  compareTo_hpufkf_k$(other) {
    return Duration$compareTo_impl_ftdocj_0(this, other);
  }
  toString() {
    return Duration$toString_impl_o0n4dt(this.rawValue_1);
  }
  hashCode() {
    return Duration$hashCode_impl_29h7ky(this.rawValue_1);
  }
  equals(other) {
    return Duration$equals_impl_1dwio2(this.rawValue_1, other);
  }
}
class Instant$Companion {
  constructor() {
    Instant$Companion$instance = this;
    this.MIN_1 = new Instant(-31557014167219200n, 0);
    this.MAX_1 = new Instant(31556889864403199n, 999999999);
  }
  fromEpochMilliseconds_ksuokv_k$(epochMilliseconds) {
    // Inline function 'kotlin.floorDiv' call
    var q = divide(epochMilliseconds, 1000n);
    if ((epochMilliseconds ^ 1000n) < 0n && !(multiply(q, 1000n) === epochMilliseconds)) {
      var _unary__edvuaz = q;
      q = subtract(_unary__edvuaz, get_ONE());
    }
    var epochSeconds = q;
    // Inline function 'kotlin.mod' call
    var r = modulo(epochMilliseconds, 1000n);
    // Inline function 'kotlin.Long.times' call
    var this_0 = add(r, 1000n & shiftRight((r ^ 1000n) & (r | negate_0(r)), 63));
    var tmp$ret$2 = multiply(this_0, fromInt_0(1000000));
    var nanosecondsOfSecond = convertToInt(tmp$ret$2);
    return epochSeconds < -31557014167219200n ? this.MIN_1 : epochSeconds > 31556889864403199n ? this.MAX_1 : this.fromEpochSeconds_gkkc62_k$(epochSeconds, nanosecondsOfSecond);
  }
  fromEpochSeconds_9u2oec_k$(epochSeconds, nanosecondAdjustment) {
    // Inline function 'kotlin.floorDiv' call
    var other = 1000000000n;
    var q = divide(nanosecondAdjustment, other);
    if ((nanosecondAdjustment ^ other) < 0n && !(multiply(q, other) === nanosecondAdjustment)) {
      var _unary__edvuaz = q;
      q = subtract(_unary__edvuaz, get_ONE());
    }
    // Inline function 'kotlin.time.safeAddOrElse' call
    var b = q;
    var sum = add(epochSeconds, b);
    if ((epochSeconds ^ sum) < 0n && (epochSeconds ^ b) >= 0n) {
      return epochSeconds > 0n ? Instant$Companion$getInstance().MAX_1 : Instant$Companion$getInstance().MIN_1;
    }
    var seconds = sum;
    var tmp;
    if (seconds < -31557014167219200n) {
      tmp = this.MIN_1;
    } else if (seconds > 31556889864403199n) {
      tmp = this.MAX_1;
    } else {
      // Inline function 'kotlin.mod' call
      var other_0 = 1000000000n;
      var r = modulo(nanosecondAdjustment, other_0);
      var tmp$ret$3 = add(r, other_0 & shiftRight((r ^ other_0) & (r | negate_0(r)), 63));
      var nanoseconds = convertToInt(tmp$ret$3);
      tmp = new Instant(seconds, nanoseconds);
    }
    return tmp;
  }
  fromEpochSeconds_gkkc62_k$(epochSeconds, nanosecondAdjustment) {
    return this.fromEpochSeconds_9u2oec_k$(epochSeconds, fromInt_0(nanosecondAdjustment));
  }
}
class Instant {
  constructor(epochSeconds, nanosecondsOfSecond) {
    Instant$Companion$getInstance();
    Instant$static_init();
    this.epochSeconds_1 = epochSeconds;
    this.nanosecondsOfSecond_1 = nanosecondsOfSecond;
    var containsArg = this.epochSeconds_1;
    // Inline function 'kotlin.require' call
    if (!(-31557014167219200n <= containsArg ? containsArg <= 31556889864403199n : false)) {
      var message = 'Instant exceeds minimum or maximum instant';
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
    }
  }
  toEpochMilliseconds_82cfls_k$() {
    if (this.epochSeconds_1 >= 0n) {
      var tmp0 = this.epochSeconds_1;
      var tmp$ret$0;
      $l$block_1: {
        // Inline function 'kotlin.time.safeMultiplyOrElse' call
        if (1000n === 1n) {
          tmp$ret$0 = tmp0;
          break $l$block_1;
        }
        if (tmp0 === 1n) {
          tmp$ret$0 = 1000n;
          break $l$block_1;
        }
        if (tmp0 === 0n || 1000n === 0n) {
          tmp$ret$0 = 0n;
          break $l$block_1;
        }
        var total = multiply(tmp0, 1000n);
        if (!(divide(total, 1000n) === tmp0) || (tmp0 === -9223372036854775808n && 1000n === -1n) || (1000n === -9223372036854775808n && tmp0 === -1n)) {
          return 9223372036854775807n;
        }
        tmp$ret$0 = total;
      }
      var millis = tmp$ret$0;
      // Inline function 'kotlin.time.safeAddOrElse' call
      var b = fromInt_0(this.nanosecondsOfSecond_1 / 1000000 | 0);
      var sum = add(millis, b);
      if ((millis ^ sum) < 0n && (millis ^ b) >= 0n) {
        return 9223372036854775807n;
      }
      return sum;
    } else {
      // Inline function 'kotlin.Long.plus' call
      var this_0 = this.epochSeconds_1;
      var tmp0_0 = add(this_0, fromInt_0(1));
      var tmp$ret$5;
      $l$block_4: {
        // Inline function 'kotlin.time.safeMultiplyOrElse' call
        if (1000n === 1n) {
          tmp$ret$5 = tmp0_0;
          break $l$block_4;
        }
        if (tmp0_0 === 1n) {
          tmp$ret$5 = 1000n;
          break $l$block_4;
        }
        if (tmp0_0 === 0n || 1000n === 0n) {
          tmp$ret$5 = 0n;
          break $l$block_4;
        }
        var total_0 = multiply(tmp0_0, 1000n);
        if (!(divide(total_0, 1000n) === tmp0_0) || (tmp0_0 === -9223372036854775808n && 1000n === -1n) || (1000n === -9223372036854775808n && tmp0_0 === -1n)) {
          return -9223372036854775808n;
        }
        tmp$ret$5 = total_0;
      }
      var millis_0 = tmp$ret$5;
      // Inline function 'kotlin.time.safeAddOrElse' call
      var b_0 = fromInt_0((this.nanosecondsOfSecond_1 / 1000000 | 0) - 1000 | 0);
      var sum_0 = add(millis_0, b_0);
      if ((millis_0 ^ sum_0) < 0n && (millis_0 ^ b_0) >= 0n) {
        return -9223372036854775808n;
      }
      return sum_0;
    }
  }
  compareTo_nbvr66_k$(other) {
    var s = compareTo_0(this.epochSeconds_1, other.epochSeconds_1);
    if (!(s === 0)) {
      return s;
    }
    return compareTo_0(this.nanosecondsOfSecond_1, other.nanosecondsOfSecond_1);
  }
  compareTo_hpufkf_k$(other) {
    var tmp = ensureNotNull(other);
    return this.compareTo_nbvr66_k$(tmp instanceof Instant ? tmp : THROW_CCE());
  }
  equals(other) {
    var tmp;
    if (this === other) {
      tmp = true;
    } else {
      var tmp_0;
      var tmp_1;
      if (other instanceof Instant) {
        tmp_1 = this.epochSeconds_1 === other.epochSeconds_1;
      } else {
        tmp_1 = false;
      }
      if (tmp_1) {
        tmp_0 = this.nanosecondsOfSecond_1 === other.nanosecondsOfSecond_1;
      } else {
        tmp_0 = false;
      }
      tmp = tmp_0;
    }
    return tmp;
  }
  hashCode() {
    return getBigIntHashCode(this.epochSeconds_1) + imul_0(51, this.nanosecondsOfSecond_1) | 0;
  }
  toString() {
    return formatIso(this);
  }
}
class UnboundLocalDateTime$Companion {
  fromInstant_3cg6u3_k$(instant) {
    var localSecond = instant.epochSeconds_1;
    // Inline function 'kotlin.floorDiv' call
    var q = divide(localSecond, 86400n);
    if ((localSecond ^ 86400n) < 0n && !(multiply(q, 86400n) === localSecond)) {
      var _unary__edvuaz = q;
      q = subtract(_unary__edvuaz, get_ONE());
    }
    var epochDays = q;
    // Inline function 'kotlin.mod' call
    var r = modulo(localSecond, 86400n);
    var tmp$ret$1 = add(r, 86400n & shiftRight((r ^ 86400n) & (r | negate_0(r)), 63));
    var secsOfDay = convertToInt(tmp$ret$1);
    var year;
    var month;
    var day;
    // Inline function 'kotlin.run' call
    // Inline function 'kotlin.Long.plus' call
    var zeroDay = add(epochDays, fromInt_0(719528));
    // Inline function 'kotlin.Long.minus' call
    var this_0 = zeroDay;
    zeroDay = subtract(this_0, fromInt_0(60));
    var adjust = 0n;
    if (zeroDay < 0n) {
      // Inline function 'kotlin.Long.plus' call
      var this_1 = zeroDay;
      // Inline function 'kotlin.Long.div' call
      var this_2 = add(this_1, fromInt_0(1));
      // Inline function 'kotlin.Long.minus' call
      var this_3 = divide(this_2, fromInt_0(146097));
      var adjustCycles = subtract(this_3, fromInt_0(1));
      // Inline function 'kotlin.Long.times' call
      adjust = multiply(adjustCycles, fromInt_0(400));
      var tmp = zeroDay;
      // Inline function 'kotlin.Long.times' call
      var this_4 = negate_0(adjustCycles);
      var tmp$ret$10 = multiply(this_4, fromInt_0(146097));
      zeroDay = add(tmp, tmp$ret$10);
    }
    // Inline function 'kotlin.Long.plus' call
    var this_5 = multiply(numberToLong(400), zeroDay);
    // Inline function 'kotlin.Long.div' call
    var this_6 = add(this_5, fromInt_0(591));
    var yearEst = divide(this_6, fromInt_0(146097));
    var tmp_0 = zeroDay;
    var tmp_1 = multiply(numberToLong(365), yearEst);
    // Inline function 'kotlin.Long.div' call
    var this_7 = yearEst;
    var tmp$ret$13 = divide(this_7, fromInt_0(4));
    var tmp_2 = add(tmp_1, tmp$ret$13);
    // Inline function 'kotlin.Long.div' call
    var this_8 = yearEst;
    var tmp$ret$14 = divide(this_8, fromInt_0(100));
    var tmp_3 = subtract(tmp_2, tmp$ret$14);
    // Inline function 'kotlin.Long.div' call
    var this_9 = yearEst;
    var tmp$ret$15 = divide(this_9, fromInt_0(400));
    var doyEst = subtract(tmp_0, add(tmp_3, tmp$ret$15));
    if (doyEst < 0n) {
      var _unary__edvuaz_0 = yearEst;
      yearEst = subtract(_unary__edvuaz_0, get_ONE());
      var tmp_4 = zeroDay;
      var tmp_5 = multiply(numberToLong(365), yearEst);
      // Inline function 'kotlin.Long.div' call
      var this_10 = yearEst;
      var tmp$ret$16 = divide(this_10, fromInt_0(4));
      var tmp_6 = add(tmp_5, tmp$ret$16);
      // Inline function 'kotlin.Long.div' call
      var this_11 = yearEst;
      var tmp$ret$17 = divide(this_11, fromInt_0(100));
      var tmp_7 = subtract(tmp_6, tmp$ret$17);
      // Inline function 'kotlin.Long.div' call
      var this_12 = yearEst;
      var tmp$ret$18 = divide(this_12, fromInt_0(400));
      doyEst = subtract(tmp_4, add(tmp_7, tmp$ret$18));
    }
    yearEst = add(yearEst, adjust);
    var marchDoy0 = convertToInt(doyEst);
    var marchMonth0 = (imul_0(marchDoy0, 5) + 2 | 0) / 153 | 0;
    month = ((marchMonth0 + 2 | 0) % 12 | 0) + 1 | 0;
    day = (marchDoy0 - ((imul_0(marchMonth0, 306) + 5 | 0) / 10 | 0) | 0) + 1 | 0;
    var tmp0 = yearEst;
    // Inline function 'kotlin.Long.plus' call
    var other = marchMonth0 / 10 | 0;
    var tmp$ret$19 = add(tmp0, fromInt_0(other));
    year = convertToInt(tmp$ret$19);
    var hours = secsOfDay / 3600 | 0;
    var secondWithoutHours = secsOfDay - imul_0(hours, 3600) | 0;
    var minutes = secondWithoutHours / 60 | 0;
    var second = secondWithoutHours - imul_0(minutes, 60) | 0;
    return new UnboundLocalDateTime(year, month, day, hours, minutes, second, instant.nanosecondsOfSecond_1);
  }
}
class UnboundLocalDateTime {
  constructor(year, month, day, hour, minute, second, nanosecond) {
    this.year_1 = year;
    this.month_1 = month;
    this.day_1 = day;
    this.hour_1 = hour;
    this.minute_1 = minute;
    this.second_1 = second;
    this.nanosecond_1 = nanosecond;
  }
  toString() {
    return 'UnboundLocalDateTime(' + this.year_1 + '-' + this.month_1 + '-' + this.day_1 + ' ' + this.hour_1 + ':' + this.minute_1 + ':' + this.second_1 + '.' + this.nanosecond_1 + ')';
  }
}
class ComparableTimeMark {}
function compareTo(other) {
  return Duration$compareTo_impl_ftdocj(this.minus_xra39v_k$(other), Duration$Companion$getInstance().ZERO_1);
}
class TimeSource$Monotonic$ValueTimeMark {
  constructor(reading) {
    this.reading_1 = reading;
  }
  elapsedNow_htaq0g_k$() {
    return TimeSource$Monotonic$ValueTimeMark$elapsedNow_impl_1lkzus(this.reading_1);
  }
  minus_xra39v_k$(other) {
    return TimeSource$Monotonic$ValueTimeMark$minus_impl_ihn8gc(this.reading_1, other);
  }
  toString() {
    return TimeSource$Monotonic$ValueTimeMark$toString_impl_jh8j3i(this.reading_1);
  }
  hashCode() {
    return TimeSource$Monotonic$ValueTimeMark$hashCode_impl_tspm2r(this.reading_1);
  }
  equals(other) {
    return TimeSource$Monotonic$ValueTimeMark$equals_impl_8yi8x(this.reading_1, other);
  }
  compareTo_hpufkf_k$(other) {
    return TimeSource$Monotonic$ValueTimeMark$compareTo_impl_emhupw(this, other);
  }
}
class TimeSource$Monotonic {
  markNow_ns2ype_k$() {
    return MonotonicTimeSource$getInstance().markNow_ns2ype_k$();
  }
  toString() {
    return toString_1(MonotonicTimeSource$getInstance());
  }
}
class Result$Companion {}
class Result$Failure {
  constructor(exception) {
    this.exception_1 = exception;
  }
  equals(other) {
    var tmp;
    if (other instanceof Result$Failure) {
      tmp = equals(this.exception_1, other.exception_1);
    } else {
      tmp = false;
    }
    return tmp;
  }
  hashCode() {
    return hashCode(this.exception_1);
  }
  toString() {
    return 'Failure(' + this.exception_1.toString() + ')';
  }
}
class Result {
  constructor(value) {
    this.value_1 = value;
  }
  toString() {
    return Result$toString_impl_tkvsqu(this.value_1);
  }
  hashCode() {
    return Result$hashCode_impl_jp2cff(this.value_1);
  }
  equals(other) {
    return Result$equals_impl_twazd3(this.value_1, other);
  }
}
class Pair {
  constructor(first, second) {
    this.first_1 = first;
    this.second_1 = second;
  }
  toString() {
    return '(' + toString_0(this.first_1) + ', ' + toString_0(this.second_1) + ')';
  }
  component1_7eebsc_k$() {
    return this.first_1;
  }
  component2_7eebsb_k$() {
    return this.second_1;
  }
  hashCode() {
    var result = this.first_1 == null ? 0 : hashCode(this.first_1);
    result = imul_0(result, 31) + (this.second_1 == null ? 0 : hashCode(this.second_1)) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof Pair))
      return false;
    if (!equals(this.first_1, other.first_1))
      return false;
    if (!equals(this.second_1, other.second_1))
      return false;
    return true;
  }
}
class GamePhase extends Enum {}
class GameRound extends Enum {
  get_cumulativeMysteryThreshold_nri2dk_k$() {
    switch (this.ordinal_1) {
      case 0:
        var tmp = 2;
        break;
      case 1:
        tmp = 3;
        break;
      case 2:
        tmp = 4;
        break;
      default:
        throwNoWhenBranchMatchedException(this);
        break;
    }
    return tmp;
  }
  next_20eer_k$() {
    switch (this.ordinal_1) {
      case 0:
        var tmp = GameRound$ROUND_2$getInstance();
        break;
      case 1:
        tmp = GameRound$ROUND_3$getInstance();
        break;
      case 2:
        tmp = null;
        break;
      default:
        throwNoWhenBranchMatchedException(this);
        break;
    }
    return tmp;
  }
}
class PlayerRole extends Enum {}
class EliminationReason extends Enum {}
class ChallengeType extends Enum {}
class JokerStatus extends Enum {}
class GameWinnerType extends Enum {}
class WillStatus extends Enum {}
class WillType extends Enum {}
class WillRecord {
  constructor(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt) {
    targetPlayerId = targetPlayerId === VOID ? null : targetPlayerId;
    targetPlayerNickname = targetPlayerNickname === VOID ? null : targetPlayerNickname;
    answerText = answerText === VOID ? null : answerText;
    isSelfInference = isSelfInference === VOID ? false : isSelfInference;
    submittedAt = submittedAt === VOID ? Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$() : submittedAt;
    this.id_1 = id;
    this.playerId_1 = playerId;
    this.playerNickname_1 = playerNickname;
    this.playerAvatarId_1 = playerAvatarId;
    this.willType_1 = willType;
    this.targetPlayerId_1 = targetPlayerId;
    this.targetPlayerNickname_1 = targetPlayerNickname;
    this.payloadText_1 = payloadText;
    this.answerText_1 = answerText;
    this.isSelfInference_1 = isSelfInference;
    this.submittedAt_1 = submittedAt;
  }
  copy_kleow5_k$(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt) {
    return new WillRecord(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt);
  }
  copy$default_jc3t4w_k$(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt, $super) {
    id = id === VOID ? this.id_1 : id;
    playerId = playerId === VOID ? this.playerId_1 : playerId;
    playerNickname = playerNickname === VOID ? this.playerNickname_1 : playerNickname;
    playerAvatarId = playerAvatarId === VOID ? this.playerAvatarId_1 : playerAvatarId;
    willType = willType === VOID ? this.willType_1 : willType;
    targetPlayerId = targetPlayerId === VOID ? this.targetPlayerId_1 : targetPlayerId;
    targetPlayerNickname = targetPlayerNickname === VOID ? this.targetPlayerNickname_1 : targetPlayerNickname;
    payloadText = payloadText === VOID ? this.payloadText_1 : payloadText;
    answerText = answerText === VOID ? this.answerText_1 : answerText;
    isSelfInference = isSelfInference === VOID ? this.isSelfInference_1 : isSelfInference;
    submittedAt = submittedAt === VOID ? this.submittedAt_1 : submittedAt;
    return $super === VOID ? this.copy_kleow5_k$(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt) : $super.copy_kleow5_k$.call(this, id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, submittedAt);
  }
  toString() {
    return 'WillRecord(' + 'id=' + this.id_1 + ', ' + 'playerId=' + this.playerId_1 + ', ' + 'playerNickname=' + this.playerNickname_1 + ', ' + 'playerAvatarId=' + this.playerAvatarId_1 + ', ' + 'willType=' + this.willType_1.toString() + ', ' + 'targetPlayerId=' + this.targetPlayerId_1 + ', ' + 'targetPlayerNickname=' + this.targetPlayerNickname_1 + ', ' + 'payloadText=' + this.payloadText_1 + ', ' + 'answerText=' + this.answerText_1 + ', ' + 'isSelfInference=' + this.isSelfInference_1 + ', ' + 'submittedAt=' + this.submittedAt_1.toString() + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.playerId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.playerNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.playerAvatarId_1) | 0;
    result = imul_0(result, 31) + this.willType_1.hashCode() | 0;
    result = imul_0(result, 31) + (this.targetPlayerId_1 == null ? 0 : getStringHashCode(this.targetPlayerId_1)) | 0;
    result = imul_0(result, 31) + (this.targetPlayerNickname_1 == null ? 0 : getStringHashCode(this.targetPlayerNickname_1)) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.payloadText_1) | 0;
    result = imul_0(result, 31) + (this.answerText_1 == null ? 0 : getStringHashCode(this.answerText_1)) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isSelfInference_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.submittedAt_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof WillRecord))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.playerId_1 === other.playerId_1))
      return false;
    if (!(this.playerNickname_1 === other.playerNickname_1))
      return false;
    if (!(this.playerAvatarId_1 === other.playerAvatarId_1))
      return false;
    if (!this.willType_1.equals(other.willType_1))
      return false;
    if (!(this.targetPlayerId_1 == other.targetPlayerId_1))
      return false;
    if (!(this.targetPlayerNickname_1 == other.targetPlayerNickname_1))
      return false;
    if (!(this.payloadText_1 === other.payloadText_1))
      return false;
    if (!(this.answerText_1 == other.answerText_1))
      return false;
    if (!(this.isSelfInference_1 === other.isSelfInference_1))
      return false;
    if (!(this.submittedAt_1 === other.submittedAt_1))
      return false;
    return true;
  }
}
class Player {
  constructor(id, nickname, avatarId, role, isReady, isConnected, isEliminated) {
    role = role === VOID ? PlayerRole$DETECTIVE$getInstance() : role;
    isReady = isReady === VOID ? false : isReady;
    isConnected = isConnected === VOID ? true : isConnected;
    isEliminated = isEliminated === VOID ? false : isEliminated;
    this.id_1 = id;
    this.nickname_1 = nickname;
    this.avatarId_1 = avatarId;
    this.role_1 = role;
    this.isReady_1 = isReady;
    this.isConnected_1 = isConnected;
    this.isEliminated_1 = isEliminated;
  }
  copy_ew9tb1_k$(id, nickname, avatarId, role, isReady, isConnected, isEliminated) {
    return new Player(id, nickname, avatarId, role, isReady, isConnected, isEliminated);
  }
  copy$default_uy5my4_k$(id, nickname, avatarId, role, isReady, isConnected, isEliminated, $super) {
    id = id === VOID ? this.id_1 : id;
    nickname = nickname === VOID ? this.nickname_1 : nickname;
    avatarId = avatarId === VOID ? this.avatarId_1 : avatarId;
    role = role === VOID ? this.role_1 : role;
    isReady = isReady === VOID ? this.isReady_1 : isReady;
    isConnected = isConnected === VOID ? this.isConnected_1 : isConnected;
    isEliminated = isEliminated === VOID ? this.isEliminated_1 : isEliminated;
    return $super === VOID ? this.copy_ew9tb1_k$(id, nickname, avatarId, role, isReady, isConnected, isEliminated) : $super.copy_ew9tb1_k$.call(this, id, nickname, avatarId, role, isReady, isConnected, isEliminated);
  }
  toString() {
    return 'Player(' + 'id=' + this.id_1 + ', ' + 'nickname=' + this.nickname_1 + ', ' + 'avatarId=' + this.avatarId_1 + ', ' + 'role=' + this.role_1.toString() + ', ' + 'isReady=' + this.isReady_1 + ', ' + 'isConnected=' + this.isConnected_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.nickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.avatarId_1) | 0;
    result = imul_0(result, 31) + this.role_1.hashCode() | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isReady_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isConnected_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof Player))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.nickname_1 === other.nickname_1))
      return false;
    if (!(this.avatarId_1 === other.avatarId_1))
      return false;
    if (!this.role_1.equals(other.role_1))
      return false;
    if (!(this.isReady_1 === other.isReady_1))
      return false;
    if (!(this.isConnected_1 === other.isConnected_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    return true;
  }
}
class Question {
  constructor(id, authorId, text) {
    this.id_1 = id;
    this.authorId_1 = authorId;
    this.text_1 = text;
  }
  toString() {
    return 'Question(' + 'id=' + this.id_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof Question))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class Answer {
  constructor(id, questionId, answererId, text) {
    this.id_1 = id;
    this.questionId_1 = questionId;
    this.answererId_1 = answererId;
    this.text_1 = text;
  }
  toString() {
    return 'Answer(' + 'id=' + this.id_1 + ', ' + 'questionId=' + this.questionId_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.questionId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof Answer))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.questionId_1 === other.questionId_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class QuestionPackage {
  constructor(id, authorId, answererId, questionIds, recipientIds) {
    this.id_1 = id;
    this.authorId_1 = authorId;
    this.answererId_1 = answererId;
    this.questionIds_1 = questionIds;
    this.recipientIds_1 = recipientIds;
  }
  toString() {
    return 'QuestionPackage(' + 'id=' + this.id_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'questionIds=' + toString_1(this.questionIds_1) + ', ' + 'recipientIds=' + toString_1(this.recipientIds_1) + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + hashCode(this.questionIds_1) | 0;
    result = imul_0(result, 31) + hashCode(this.recipientIds_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof QuestionPackage))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!equals(this.questionIds_1, other.questionIds_1))
      return false;
    if (!equals(this.recipientIds_1, other.recipientIds_1))
      return false;
    return true;
  }
}
class RoundState {
  constructor(currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved) {
    currentRound = currentRound === VOID ? GameRound$ROUND_1$getInstance() : currentRound;
    originalPlayerCount = originalPlayerCount === VOID ? 0 : originalPlayerCount;
    durationMinutes = durationMinutes === VOID ? 0 : durationMinutes;
    durationMillis = durationMillis === VOID ? 0n : durationMillis;
    startedAtEpochMillis = startedAtEpochMillis === VOID ? 0n : startedAtEpochMillis;
    deadlineEpochMillis = deadlineEpochMillis === VOID ? 0n : deadlineEpochMillis;
    isResolved = isResolved === VOID ? false : isResolved;
    this.currentRound_1 = currentRound;
    this.originalPlayerCount_1 = originalPlayerCount;
    this.durationMinutes_1 = durationMinutes;
    this.durationMillis_1 = durationMillis;
    this.startedAtEpochMillis_1 = startedAtEpochMillis;
    this.deadlineEpochMillis_1 = deadlineEpochMillis;
    this.isResolved_1 = isResolved;
  }
  copy_xycjem_k$(currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved) {
    return new RoundState(currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved);
  }
  copy$default_46043j_k$(currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved, $super) {
    currentRound = currentRound === VOID ? this.currentRound_1 : currentRound;
    originalPlayerCount = originalPlayerCount === VOID ? this.originalPlayerCount_1 : originalPlayerCount;
    durationMinutes = durationMinutes === VOID ? this.durationMinutes_1 : durationMinutes;
    durationMillis = durationMillis === VOID ? this.durationMillis_1 : durationMillis;
    startedAtEpochMillis = startedAtEpochMillis === VOID ? this.startedAtEpochMillis_1 : startedAtEpochMillis;
    deadlineEpochMillis = deadlineEpochMillis === VOID ? this.deadlineEpochMillis_1 : deadlineEpochMillis;
    isResolved = isResolved === VOID ? this.isResolved_1 : isResolved;
    return $super === VOID ? this.copy_xycjem_k$(currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved) : $super.copy_xycjem_k$.call(this, currentRound, originalPlayerCount, durationMinutes, durationMillis, startedAtEpochMillis, deadlineEpochMillis, isResolved);
  }
  toString() {
    return 'RoundState(' + 'currentRound=' + this.currentRound_1.toString() + ', ' + 'originalPlayerCount=' + this.originalPlayerCount_1 + ', ' + 'durationMinutes=' + this.durationMinutes_1 + ', ' + 'durationMillis=' + this.durationMillis_1.toString() + ', ' + 'startedAtEpochMillis=' + this.startedAtEpochMillis_1.toString() + ', ' + 'deadlineEpochMillis=' + this.deadlineEpochMillis_1.toString() + ', ' + 'isResolved=' + this.isResolved_1 + ')';
  }
  hashCode() {
    var result = this.currentRound_1.hashCode();
    result = imul_0(result, 31) + this.originalPlayerCount_1 | 0;
    result = imul_0(result, 31) + this.durationMinutes_1 | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.durationMillis_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.startedAtEpochMillis_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.deadlineEpochMillis_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isResolved_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof RoundState))
      return false;
    if (!this.currentRound_1.equals(other.currentRound_1))
      return false;
    if (!(this.originalPlayerCount_1 === other.originalPlayerCount_1))
      return false;
    if (!(this.durationMinutes_1 === other.durationMinutes_1))
      return false;
    if (!(this.durationMillis_1 === other.durationMillis_1))
      return false;
    if (!(this.startedAtEpochMillis_1 === other.startedAtEpochMillis_1))
      return false;
    if (!(this.deadlineEpochMillis_1 === other.deadlineEpochMillis_1))
      return false;
    if (!(this.isResolved_1 === other.isResolved_1))
      return false;
    return true;
  }
}
class PlayerProgress$Companion {
  constructor() {
    PlayerProgress$Companion$instance = this;
    this.DEFAULT_TOLERATED_MISTAKES_1 = ValidationRules$instance.calculateInitialAllowance$default_1mshjg_k$(4);
  }
}
class PlayerProgress {
  constructor(playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic) {
    PlayerProgress$Companion$getInstance();
    role = role === VOID ? PlayerRole$DETECTIVE$getInstance() : role;
    solvedChallenges = solvedChallenges === VOID ? emptySet() : solvedChallenges;
    solvedSuspects = solvedSuspects === VOID ? emptyMap() : solvedSuspects;
    ordinaryMistakesUsed = ordinaryMistakesUsed === VOID ? 0 : ordinaryMistakesUsed;
    ordinaryMistakeAllowance = ordinaryMistakeAllowance === VOID ? PlayerProgress$Companion$getInstance().DEFAULT_TOLERATED_MISTAKES_1 : ordinaryMistakeAllowance;
    bonusMistakeAllowance = bonusMistakeAllowance === VOID ? 0 : bonusMistakeAllowance;
    forfeitedAllowance = forfeitedAllowance === VOID ? 0 : forfeitedAllowance;
    jokerIdentificationFailures = jokerIdentificationFailures === VOID ? 0 : jokerIdentificationFailures;
    hasCorrectlyIdentifiedJoker = hasCorrectlyIdentifiedJoker === VOID ? false : hasCorrectlyIdentifiedJoker;
    jokerRewardGranted = jokerRewardGranted === VOID ? false : jokerRewardGranted;
    isEliminated = isEliminated === VOID ? false : isEliminated;
    eliminationReason = eliminationReason === VOID ? null : eliminationReason;
    evidencePackagePublic = evidencePackagePublic === VOID ? false : evidencePackagePublic;
    PlayerProgress$static_init();
    this.playerId_1 = playerId;
    this.role_1 = role;
    this.solvedChallenges_1 = solvedChallenges;
    this.solvedSuspects_1 = solvedSuspects;
    this.ordinaryMistakesUsed_1 = ordinaryMistakesUsed;
    this.ordinaryMistakeAllowance_1 = ordinaryMistakeAllowance;
    this.bonusMistakeAllowance_1 = bonusMistakeAllowance;
    this.forfeitedAllowance_1 = forfeitedAllowance;
    this.jokerIdentificationFailures_1 = jokerIdentificationFailures;
    this.hasCorrectlyIdentifiedJoker_1 = hasCorrectlyIdentifiedJoker;
    this.jokerRewardGranted_1 = jokerRewardGranted;
    this.isEliminated_1 = isEliminated;
    this.eliminationReason_1 = eliminationReason;
    this.evidencePackagePublic_1 = evidencePackagePublic;
  }
  get_isComplete_rto93g_k$() {
    return this.solvedChallenges_1.get_size_woubt6_k$() === get_entries().get_size_woubt6_k$();
  }
  get_totalMistakeAllowance_mipaxh_k$() {
    // Inline function 'kotlin.comparisons.maxOf' call
    var b = (this.ordinaryMistakeAllowance_1 + this.bonusMistakeAllowance_1 | 0) - this.forfeitedAllowance_1 | 0;
    return Math.max(0, b);
  }
  get_remainingMistakes_6klcqm_k$() {
    // Inline function 'kotlin.comparisons.maxOf' call
    var b = this.get_totalMistakeAllowance_mipaxh_k$() - this.ordinaryMistakesUsed_1 | 0;
    return Math.max(0, b);
  }
  get_isOnLastChance_taqd4s_k$() {
    return !this.isEliminated_1 && this.get_remainingMistakes_6klcqm_k$() === 0;
  }
  copy_w5m2z0_k$(playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic) {
    return new PlayerProgress(playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic);
  }
  copy$default_p7nwvf_k$(playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic, $super) {
    playerId = playerId === VOID ? this.playerId_1 : playerId;
    role = role === VOID ? this.role_1 : role;
    solvedChallenges = solvedChallenges === VOID ? this.solvedChallenges_1 : solvedChallenges;
    solvedSuspects = solvedSuspects === VOID ? this.solvedSuspects_1 : solvedSuspects;
    ordinaryMistakesUsed = ordinaryMistakesUsed === VOID ? this.ordinaryMistakesUsed_1 : ordinaryMistakesUsed;
    ordinaryMistakeAllowance = ordinaryMistakeAllowance === VOID ? this.ordinaryMistakeAllowance_1 : ordinaryMistakeAllowance;
    bonusMistakeAllowance = bonusMistakeAllowance === VOID ? this.bonusMistakeAllowance_1 : bonusMistakeAllowance;
    forfeitedAllowance = forfeitedAllowance === VOID ? this.forfeitedAllowance_1 : forfeitedAllowance;
    jokerIdentificationFailures = jokerIdentificationFailures === VOID ? this.jokerIdentificationFailures_1 : jokerIdentificationFailures;
    hasCorrectlyIdentifiedJoker = hasCorrectlyIdentifiedJoker === VOID ? this.hasCorrectlyIdentifiedJoker_1 : hasCorrectlyIdentifiedJoker;
    jokerRewardGranted = jokerRewardGranted === VOID ? this.jokerRewardGranted_1 : jokerRewardGranted;
    isEliminated = isEliminated === VOID ? this.isEliminated_1 : isEliminated;
    eliminationReason = eliminationReason === VOID ? this.eliminationReason_1 : eliminationReason;
    evidencePackagePublic = evidencePackagePublic === VOID ? this.evidencePackagePublic_1 : evidencePackagePublic;
    return $super === VOID ? this.copy_w5m2z0_k$(playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic) : $super.copy_w5m2z0_k$.call(this, playerId, role, solvedChallenges, solvedSuspects, ordinaryMistakesUsed, ordinaryMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, jokerIdentificationFailures, hasCorrectlyIdentifiedJoker, jokerRewardGranted, isEliminated, eliminationReason, evidencePackagePublic);
  }
  toString() {
    return 'PlayerProgress(' + 'playerId=' + this.playerId_1 + ', ' + 'role=' + this.role_1.toString() + ', ' + 'solvedChallenges=' + toString_1(this.solvedChallenges_1) + ', ' + 'solvedSuspects=' + toString_1(this.solvedSuspects_1) + ', ' + 'ordinaryMistakesUsed=' + this.ordinaryMistakesUsed_1 + ', ' + 'ordinaryMistakeAllowance=' + this.ordinaryMistakeAllowance_1 + ', ' + 'bonusMistakeAllowance=' + this.bonusMistakeAllowance_1 + ', ' + 'forfeitedAllowance=' + this.forfeitedAllowance_1 + ', ' + 'jokerIdentificationFailures=' + this.jokerIdentificationFailures_1 + ', ' + 'hasCorrectlyIdentifiedJoker=' + this.hasCorrectlyIdentifiedJoker_1 + ', ' + 'jokerRewardGranted=' + this.jokerRewardGranted_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ', ' + 'eliminationReason=' + toString_0(this.eliminationReason_1) + ', ' + 'evidencePackagePublic=' + this.evidencePackagePublic_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.playerId_1);
    result = imul_0(result, 31) + this.role_1.hashCode() | 0;
    result = imul_0(result, 31) + hashCode(this.solvedChallenges_1) | 0;
    result = imul_0(result, 31) + hashCode(this.solvedSuspects_1) | 0;
    result = imul_0(result, 31) + this.ordinaryMistakesUsed_1 | 0;
    result = imul_0(result, 31) + this.ordinaryMistakeAllowance_1 | 0;
    result = imul_0(result, 31) + this.bonusMistakeAllowance_1 | 0;
    result = imul_0(result, 31) + this.forfeitedAllowance_1 | 0;
    result = imul_0(result, 31) + this.jokerIdentificationFailures_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.hasCorrectlyIdentifiedJoker_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.jokerRewardGranted_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    result = imul_0(result, 31) + (this.eliminationReason_1 == null ? 0 : this.eliminationReason_1.hashCode()) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.evidencePackagePublic_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof PlayerProgress))
      return false;
    if (!(this.playerId_1 === other.playerId_1))
      return false;
    if (!this.role_1.equals(other.role_1))
      return false;
    if (!equals(this.solvedChallenges_1, other.solvedChallenges_1))
      return false;
    if (!equals(this.solvedSuspects_1, other.solvedSuspects_1))
      return false;
    if (!(this.ordinaryMistakesUsed_1 === other.ordinaryMistakesUsed_1))
      return false;
    if (!(this.ordinaryMistakeAllowance_1 === other.ordinaryMistakeAllowance_1))
      return false;
    if (!(this.bonusMistakeAllowance_1 === other.bonusMistakeAllowance_1))
      return false;
    if (!(this.forfeitedAllowance_1 === other.forfeitedAllowance_1))
      return false;
    if (!(this.jokerIdentificationFailures_1 === other.jokerIdentificationFailures_1))
      return false;
    if (!(this.hasCorrectlyIdentifiedJoker_1 === other.hasCorrectlyIdentifiedJoker_1))
      return false;
    if (!(this.jokerRewardGranted_1 === other.jokerRewardGranted_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    if (!equals(this.eliminationReason_1, other.eliminationReason_1))
      return false;
    if (!(this.evidencePackagePublic_1 === other.evidencePackagePublic_1))
      return false;
    return true;
  }
}
class GuessValidationResult {}
class GuessValidationResult$Correct extends GuessValidationResult {
  constructor(challengeType) {
    super();
    this.challengeType_1 = challengeType;
  }
  toString() {
    return 'Correct(' + 'challengeType=' + this.challengeType_1.toString() + ')';
  }
  hashCode() {
    return this.challengeType_1.hashCode();
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof GuessValidationResult$Correct))
      return false;
    if (!this.challengeType_1.equals(other.challengeType_1))
      return false;
    return true;
  }
}
class GuessValidationResult$Incorrect extends GuessValidationResult {
  constructor(challengeType, currentMistakes, isEliminated) {
    super();
    this.challengeType_1 = challengeType;
    this.currentMistakes_1 = currentMistakes;
    this.isEliminated_1 = isEliminated;
  }
  toString() {
    return 'Incorrect(' + 'challengeType=' + this.challengeType_1.toString() + ', ' + 'currentMistakes=' + this.currentMistakes_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ')';
  }
  hashCode() {
    var result = this.challengeType_1.hashCode();
    result = imul_0(result, 31) + this.currentMistakes_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof GuessValidationResult$Incorrect))
      return false;
    if (!this.challengeType_1.equals(other.challengeType_1))
      return false;
    if (!(this.currentMistakes_1 === other.currentMistakes_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    return true;
  }
}
class GuessValidationResult$AlreadySolved extends GuessValidationResult {
  constructor(challengeType) {
    super();
    this.challengeType_1 = challengeType;
  }
  toString() {
    return 'AlreadySolved(' + 'challengeType=' + this.challengeType_1.toString() + ')';
  }
  hashCode() {
    return this.challengeType_1.hashCode();
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof GuessValidationResult$AlreadySolved))
      return false;
    if (!this.challengeType_1.equals(other.challengeType_1))
      return false;
    return true;
  }
}
class GuessValidationResult$PlayerEliminated extends GuessValidationResult {
  constructor() {
    GuessValidationResult$PlayerEliminated$instance = null;
    super();
    GuessValidationResult$PlayerEliminated$instance = this;
  }
  toString() {
    return 'PlayerEliminated';
  }
  hashCode() {
    return -107008215;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof GuessValidationResult$PlayerEliminated))
      return false;
    return true;
  }
}
class GuessValidationResult$InvalidSubmission extends GuessValidationResult {
  constructor(reason) {
    super();
    this.reason_1 = reason;
  }
  toString() {
    return 'InvalidSubmission(' + 'reason=' + this.reason_1 + ')';
  }
  hashCode() {
    return getStringHashCode(this.reason_1);
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof GuessValidationResult$InvalidSubmission))
      return false;
    if (!(this.reason_1 === other.reason_1))
      return false;
    return true;
  }
}
class JokerIdentificationResult {}
class JokerIdentificationResult$Correct extends JokerIdentificationResult {
  constructor(bonusMistakesAwarded) {
    super();
    this.bonusMistakesAwarded_1 = bonusMistakesAwarded;
  }
  toString() {
    return 'Correct(' + 'bonusMistakesAwarded=' + this.bonusMistakesAwarded_1 + ')';
  }
  hashCode() {
    return this.bonusMistakesAwarded_1;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerIdentificationResult$Correct))
      return false;
    if (!(this.bonusMistakesAwarded_1 === other.bonusMistakesAwarded_1))
      return false;
    return true;
  }
}
class JokerIdentificationResult$IncorrectFirst extends JokerIdentificationResult {
  constructor(bonusForfeited) {
    super();
    this.bonusForfeited_1 = bonusForfeited;
  }
  toString() {
    return 'IncorrectFirst(' + 'bonusForfeited=' + this.bonusForfeited_1 + ')';
  }
  hashCode() {
    return this.bonusForfeited_1;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerIdentificationResult$IncorrectFirst))
      return false;
    if (!(this.bonusForfeited_1 === other.bonusForfeited_1))
      return false;
    return true;
  }
}
class JokerIdentificationResult$IncorrectSecondEliminated extends JokerIdentificationResult {
  constructor() {
    JokerIdentificationResult$IncorrectSecondEliminated$instance = null;
    super();
    JokerIdentificationResult$IncorrectSecondEliminated$instance = this;
  }
  toString() {
    return 'IncorrectSecondEliminated';
  }
  hashCode() {
    return 610281670;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerIdentificationResult$IncorrectSecondEliminated))
      return false;
    return true;
  }
}
class JokerIdentificationResult$InvalidSubmission extends JokerIdentificationResult {
  constructor(reason) {
    super();
    this.reason_1 = reason;
  }
  toString() {
    return 'InvalidSubmission(' + 'reason=' + this.reason_1 + ')';
  }
  hashCode() {
    return getStringHashCode(this.reason_1);
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerIdentificationResult$InvalidSubmission))
      return false;
    if (!(this.reason_1 === other.reason_1))
      return false;
    return true;
  }
}
class PublicRevealedPackage {
  constructor(packageId, eliminatedPlayerId, eliminatedPlayerNickname, authorId, authorNickname, answererId, answererNickname, questions, answers, revealedAtEpochMillis) {
    revealedAtEpochMillis = revealedAtEpochMillis === VOID ? Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$() : revealedAtEpochMillis;
    this.packageId_1 = packageId;
    this.eliminatedPlayerId_1 = eliminatedPlayerId;
    this.eliminatedPlayerNickname_1 = eliminatedPlayerNickname;
    this.authorId_1 = authorId;
    this.authorNickname_1 = authorNickname;
    this.answererId_1 = answererId;
    this.answererNickname_1 = answererNickname;
    this.questions_1 = questions;
    this.answers_1 = answers;
    this.revealedAtEpochMillis_1 = revealedAtEpochMillis;
  }
  toString() {
    return 'PublicRevealedPackage(' + 'packageId=' + this.packageId_1 + ', ' + 'eliminatedPlayerId=' + this.eliminatedPlayerId_1 + ', ' + 'eliminatedPlayerNickname=' + this.eliminatedPlayerNickname_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'authorNickname=' + this.authorNickname_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'answererNickname=' + this.answererNickname_1 + ', ' + 'questions=' + toString_1(this.questions_1) + ', ' + 'answers=' + toString_1(this.answers_1) + ', ' + 'revealedAtEpochMillis=' + this.revealedAtEpochMillis_1.toString() + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.packageId_1);
    result = imul_0(result, 31) + getStringHashCode(this.eliminatedPlayerId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.eliminatedPlayerNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.authorNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererNickname_1) | 0;
    result = imul_0(result, 31) + hashCode(this.questions_1) | 0;
    result = imul_0(result, 31) + hashCode(this.answers_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.revealedAtEpochMillis_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof PublicRevealedPackage))
      return false;
    if (!(this.packageId_1 === other.packageId_1))
      return false;
    if (!(this.eliminatedPlayerId_1 === other.eliminatedPlayerId_1))
      return false;
    if (!(this.eliminatedPlayerNickname_1 === other.eliminatedPlayerNickname_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.authorNickname_1 === other.authorNickname_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!(this.answererNickname_1 === other.answererNickname_1))
      return false;
    if (!equals(this.questions_1, other.questions_1))
      return false;
    if (!equals(this.answers_1, other.answers_1))
      return false;
    if (!(this.revealedAtEpochMillis_1 === other.revealedAtEpochMillis_1))
      return false;
    return true;
  }
}
class JokerLetter {
  constructor(recipientId, recipientNickname, roomPin, jokerTarget, issuedAtEpochMillis) {
    this.recipientId_1 = recipientId;
    this.recipientNickname_1 = recipientNickname;
    this.roomPin_1 = roomPin;
    this.jokerTarget_1 = jokerTarget;
    this.issuedAtEpochMillis_1 = issuedAtEpochMillis;
  }
  toString() {
    return 'JokerLetter(' + 'recipientId=' + this.recipientId_1 + ', ' + 'recipientNickname=' + this.recipientNickname_1 + ', ' + 'roomPin=' + this.roomPin_1 + ', ' + 'jokerTarget=' + this.jokerTarget_1 + ', ' + 'issuedAtEpochMillis=' + this.issuedAtEpochMillis_1.toString() + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.recipientId_1);
    result = imul_0(result, 31) + getStringHashCode(this.recipientNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.roomPin_1) | 0;
    result = imul_0(result, 31) + this.jokerTarget_1 | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.issuedAtEpochMillis_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerLetter))
      return false;
    if (!(this.recipientId_1 === other.recipientId_1))
      return false;
    if (!(this.recipientNickname_1 === other.recipientNickname_1))
      return false;
    if (!(this.roomPin_1 === other.roomPin_1))
      return false;
    if (!(this.jokerTarget_1 === other.jokerTarget_1))
      return false;
    if (!(this.issuedAtEpochMillis_1 === other.issuedAtEpochMillis_1))
      return false;
    return true;
  }
}
class JokerCompleteDatabase$QuestionSummary {
  constructor(id, authorId, authorNickname, text) {
    this.id_1 = id;
    this.authorId_1 = authorId;
    this.authorNickname_1 = authorNickname;
    this.text_1 = text;
  }
  toString() {
    return 'QuestionSummary(' + 'id=' + this.id_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'authorNickname=' + this.authorNickname_1 + ', ' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.authorNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerCompleteDatabase$QuestionSummary))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.authorNickname_1 === other.authorNickname_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class JokerCompleteDatabase$AnswerSummary {
  constructor(id, questionId, answererId, answererNickname, text) {
    this.id_1 = id;
    this.questionId_1 = questionId;
    this.answererId_1 = answererId;
    this.answererNickname_1 = answererNickname;
    this.text_1 = text;
  }
  toString() {
    return 'AnswerSummary(' + 'id=' + this.id_1 + ', ' + 'questionId=' + this.questionId_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'answererNickname=' + this.answererNickname_1 + ', ' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.questionId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerCompleteDatabase$AnswerSummary))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.questionId_1 === other.questionId_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!(this.answererNickname_1 === other.answererNickname_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class JokerCompleteDatabase$PackageSummary {
  constructor(id, authorId, authorNickname, answererId, answererNickname, recipientIds, questions, answers) {
    this.id_1 = id;
    this.authorId_1 = authorId;
    this.authorNickname_1 = authorNickname;
    this.answererId_1 = answererId;
    this.answererNickname_1 = answererNickname;
    this.recipientIds_1 = recipientIds;
    this.questions_1 = questions;
    this.answers_1 = answers;
  }
  toString() {
    return 'PackageSummary(' + 'id=' + this.id_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'authorNickname=' + this.authorNickname_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'answererNickname=' + this.answererNickname_1 + ', ' + 'recipientIds=' + toString_1(this.recipientIds_1) + ', ' + 'questions=' + toString_1(this.questions_1) + ', ' + 'answers=' + toString_1(this.answers_1) + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.authorNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererNickname_1) | 0;
    result = imul_0(result, 31) + hashCode(this.recipientIds_1) | 0;
    result = imul_0(result, 31) + hashCode(this.questions_1) | 0;
    result = imul_0(result, 31) + hashCode(this.answers_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerCompleteDatabase$PackageSummary))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.authorNickname_1 === other.authorNickname_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!(this.answererNickname_1 === other.answererNickname_1))
      return false;
    if (!equals(this.recipientIds_1, other.recipientIds_1))
      return false;
    if (!equals(this.questions_1, other.questions_1))
      return false;
    if (!equals(this.answers_1, other.answers_1))
      return false;
    return true;
  }
}
class JokerCompleteDatabase {
  constructor(allQuestions, allAnswers, allPackages) {
    this.allQuestions_1 = allQuestions;
    this.allAnswers_1 = allAnswers;
    this.allPackages_1 = allPackages;
  }
  toString() {
    return 'JokerCompleteDatabase(' + 'allQuestions=' + toString_1(this.allQuestions_1) + ', ' + 'allAnswers=' + toString_1(this.allAnswers_1) + ', ' + 'allPackages=' + toString_1(this.allPackages_1) + ')';
  }
  hashCode() {
    var result = hashCode(this.allQuestions_1);
    result = imul_0(result, 31) + hashCode(this.allAnswers_1) | 0;
    result = imul_0(result, 31) + hashCode(this.allPackages_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerCompleteDatabase))
      return false;
    if (!equals(this.allQuestions_1, other.allQuestions_1))
      return false;
    if (!equals(this.allAnswers_1, other.allAnswers_1))
      return false;
    if (!equals(this.allPackages_1, other.allPackages_1))
      return false;
    return true;
  }
}
class ChatLog$Companion {
  constructor() {
    this.MAX_LENGTH_1 = 500;
    this.MAX_MESSAGES_1 = 200;
  }
  isVisibleTo_ur295x_k$(message, playerId) {
    var recipient = message.recipientId_1;
    return recipient == null || recipient === playerId || message.senderId_1 === playerId;
  }
}
class ChatLog {
  constructor(limit) {
    limit = limit === VOID ? 200 : limit;
    this.limit_1 = limit;
    // Inline function 'kotlin.collections.mutableListOf' call
    this.messages_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
  }
  post_3g48lb_k$(id, senderId, senderNickname, senderAvatarId, recipientId, text, timestamp) {
    // Inline function 'kotlin.text.trim' call
    var body = toString_1(trim(isCharSequence(text) ? text : THROW_CCE()));
    var tmp;
    // Inline function 'kotlin.text.isEmpty' call
    if (charSequenceLength(body) === 0) {
      tmp = true;
    } else {
      tmp = body.length > 500;
    }
    if (tmp)
      return null;
    if (!(recipientId == null) && recipientId === senderId)
      return null;
    var message = new ChatMessageDto(id, senderId, senderNickname, senderAvatarId, recipientId, body, timestamp);
    this.messages_1.add_utx5q5_k$(message);
    if (this.messages_1.get_size_woubt6_k$() > this.limit_1) {
      this.messages_1.subList_xle3r2_k$(0, this.messages_1.get_size_woubt6_k$() - this.limit_1 | 0).clear_j9egeb_k$();
    }
    return message;
  }
  visibleTo_wja6kt_k$(playerId) {
    // Inline function 'kotlin.collections.filter' call
    var tmp0 = this.messages_1;
    // Inline function 'kotlin.collections.filterTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      if (ChatLog$Companion$instance.isVisibleTo_ur295x_k$(element, playerId)) {
        destination.add_utx5q5_k$(element);
      }
    }
    return destination;
  }
}
class ClientPackageDto {
  constructor(id, questions, answers) {
    this.id_1 = id;
    this.questions_1 = questions;
    this.answers_1 = answers;
  }
  toString() {
    return 'ClientPackageDto(' + 'id=' + this.id_1 + ', ' + 'questions=' + toString_1(this.questions_1) + ', ' + 'answers=' + toString_1(this.answers_1) + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + hashCode(this.questions_1) | 0;
    result = imul_0(result, 31) + hashCode(this.answers_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ClientPackageDto))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!equals(this.questions_1, other.questions_1))
      return false;
    if (!equals(this.answers_1, other.answers_1))
      return false;
    return true;
  }
}
class AssignedQuestionDto {
  constructor(id, text) {
    this.id_1 = id;
    this.text_1 = text;
  }
  toString() {
    return 'AssignedQuestionDto(' + 'id=' + this.id_1 + ', ' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof AssignedQuestionDto))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class MyQuestionDto {
  constructor(text) {
    this.text_1 = text;
  }
  toString() {
    return 'MyQuestionDto(' + 'text=' + this.text_1 + ')';
  }
  hashCode() {
    return getStringHashCode(this.text_1);
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof MyQuestionDto))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    return true;
  }
}
class MyAnswerDto {
  constructor(questionText, answerText) {
    this.questionText_1 = questionText;
    this.answerText_1 = answerText;
  }
  toString() {
    return 'MyAnswerDto(' + 'questionText=' + this.questionText_1 + ', ' + 'answerText=' + this.answerText_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.questionText_1);
    result = imul_0(result, 31) + getStringHashCode(this.answerText_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof MyAnswerDto))
      return false;
    if (!(this.questionText_1 === other.questionText_1))
      return false;
    if (!(this.answerText_1 === other.answerText_1))
      return false;
    return true;
  }
}
class PlayerSummaryDto {
  constructor(id, nickname, avatarId, isReady, isConnected, isEliminated, solvedChallengesCount, mistakes, role, eliminationReason, hasPublicPackage) {
    role = role === VOID ? PlayerRole$DETECTIVE$getInstance() : role;
    eliminationReason = eliminationReason === VOID ? null : eliminationReason;
    hasPublicPackage = hasPublicPackage === VOID ? false : hasPublicPackage;
    this.id_1 = id;
    this.nickname_1 = nickname;
    this.avatarId_1 = avatarId;
    this.isReady_1 = isReady;
    this.isConnected_1 = isConnected;
    this.isEliminated_1 = isEliminated;
    this.solvedChallengesCount_1 = solvedChallengesCount;
    this.mistakes_1 = mistakes;
    this.role_1 = role;
    this.eliminationReason_1 = eliminationReason;
    this.hasPublicPackage_1 = hasPublicPackage;
  }
  toString() {
    return 'PlayerSummaryDto(' + 'id=' + this.id_1 + ', ' + 'nickname=' + this.nickname_1 + ', ' + 'avatarId=' + this.avatarId_1 + ', ' + 'isReady=' + this.isReady_1 + ', ' + 'isConnected=' + this.isConnected_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ', ' + 'solvedChallengesCount=' + this.solvedChallengesCount_1 + ', ' + 'mistakes=' + this.mistakes_1 + ', ' + 'role=' + this.role_1.toString() + ', ' + 'eliminationReason=' + toString_0(this.eliminationReason_1) + ', ' + 'hasPublicPackage=' + this.hasPublicPackage_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.nickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.avatarId_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isReady_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isConnected_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    result = imul_0(result, 31) + this.solvedChallengesCount_1 | 0;
    result = imul_0(result, 31) + this.mistakes_1 | 0;
    result = imul_0(result, 31) + this.role_1.hashCode() | 0;
    result = imul_0(result, 31) + (this.eliminationReason_1 == null ? 0 : this.eliminationReason_1.hashCode()) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.hasPublicPackage_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof PlayerSummaryDto))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.nickname_1 === other.nickname_1))
      return false;
    if (!(this.avatarId_1 === other.avatarId_1))
      return false;
    if (!(this.isReady_1 === other.isReady_1))
      return false;
    if (!(this.isConnected_1 === other.isConnected_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    if (!(this.solvedChallengesCount_1 === other.solvedChallengesCount_1))
      return false;
    if (!(this.mistakes_1 === other.mistakes_1))
      return false;
    if (!this.role_1.equals(other.role_1))
      return false;
    if (!equals(this.eliminationReason_1, other.eliminationReason_1))
      return false;
    if (!(this.hasPublicPackage_1 === other.hasPublicPackage_1))
      return false;
    return true;
  }
}
class JokerRevealDto {
  constructor(jokerPlayerId, jokerTarget, eligibleEliminationCount, jokerWon) {
    this.jokerPlayerId_1 = jokerPlayerId;
    this.jokerTarget_1 = jokerTarget;
    this.eligibleEliminationCount_1 = eligibleEliminationCount;
    this.jokerWon_1 = jokerWon;
  }
  toString() {
    return 'JokerRevealDto(' + 'jokerPlayerId=' + this.jokerPlayerId_1 + ', ' + 'jokerTarget=' + this.jokerTarget_1 + ', ' + 'eligibleEliminationCount=' + this.eligibleEliminationCount_1 + ', ' + 'jokerWon=' + this.jokerWon_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.jokerPlayerId_1);
    result = imul_0(result, 31) + this.jokerTarget_1 | 0;
    result = imul_0(result, 31) + this.eligibleEliminationCount_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.jokerWon_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof JokerRevealDto))
      return false;
    if (!(this.jokerPlayerId_1 === other.jokerPlayerId_1))
      return false;
    if (!(this.jokerTarget_1 === other.jokerTarget_1))
      return false;
    if (!(this.eligibleEliminationCount_1 === other.eligibleEliminationCount_1))
      return false;
    if (!(this.jokerWon_1 === other.jokerWon_1))
      return false;
    return true;
  }
}
class PendingWillDto {
  constructor(playerId, deadlineSeconds) {
    deadlineSeconds = deadlineSeconds === VOID ? 45 : deadlineSeconds;
    this.playerId_1 = playerId;
    this.deadlineSeconds_1 = deadlineSeconds;
  }
  toString() {
    return 'PendingWillDto(' + 'playerId=' + this.playerId_1 + ', ' + 'deadlineSeconds=' + this.deadlineSeconds_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.playerId_1);
    result = imul_0(result, 31) + this.deadlineSeconds_1 | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof PendingWillDto))
      return false;
    if (!(this.playerId_1 === other.playerId_1))
      return false;
    if (!(this.deadlineSeconds_1 === other.deadlineSeconds_1))
      return false;
    return true;
  }
}
class WillRecordDto {
  constructor(id, playerId, playerNickname, playerAvatarId, willType, targetPlayerId, targetPlayerNickname, payloadText, answerText, isSelfInference, timestamp) {
    targetPlayerId = targetPlayerId === VOID ? null : targetPlayerId;
    targetPlayerNickname = targetPlayerNickname === VOID ? null : targetPlayerNickname;
    answerText = answerText === VOID ? null : answerText;
    isSelfInference = isSelfInference === VOID ? false : isSelfInference;
    timestamp = timestamp === VOID ? 0n : timestamp;
    this.id_1 = id;
    this.playerId_1 = playerId;
    this.playerNickname_1 = playerNickname;
    this.playerAvatarId_1 = playerAvatarId;
    this.willType_1 = willType;
    this.targetPlayerId_1 = targetPlayerId;
    this.targetPlayerNickname_1 = targetPlayerNickname;
    this.payloadText_1 = payloadText;
    this.answerText_1 = answerText;
    this.isSelfInference_1 = isSelfInference;
    this.timestamp_1 = timestamp;
  }
  toString() {
    return 'WillRecordDto(' + 'id=' + this.id_1 + ', ' + 'playerId=' + this.playerId_1 + ', ' + 'playerNickname=' + this.playerNickname_1 + ', ' + 'playerAvatarId=' + this.playerAvatarId_1 + ', ' + 'willType=' + this.willType_1 + ', ' + 'targetPlayerId=' + this.targetPlayerId_1 + ', ' + 'targetPlayerNickname=' + this.targetPlayerNickname_1 + ', ' + 'payloadText=' + this.payloadText_1 + ', ' + 'answerText=' + this.answerText_1 + ', ' + 'isSelfInference=' + this.isSelfInference_1 + ', ' + 'timestamp=' + this.timestamp_1.toString() + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.playerId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.playerNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.playerAvatarId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.willType_1) | 0;
    result = imul_0(result, 31) + (this.targetPlayerId_1 == null ? 0 : getStringHashCode(this.targetPlayerId_1)) | 0;
    result = imul_0(result, 31) + (this.targetPlayerNickname_1 == null ? 0 : getStringHashCode(this.targetPlayerNickname_1)) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.payloadText_1) | 0;
    result = imul_0(result, 31) + (this.answerText_1 == null ? 0 : getStringHashCode(this.answerText_1)) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isSelfInference_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.timestamp_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof WillRecordDto))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.playerId_1 === other.playerId_1))
      return false;
    if (!(this.playerNickname_1 === other.playerNickname_1))
      return false;
    if (!(this.playerAvatarId_1 === other.playerAvatarId_1))
      return false;
    if (!(this.willType_1 === other.willType_1))
      return false;
    if (!(this.targetPlayerId_1 == other.targetPlayerId_1))
      return false;
    if (!(this.targetPlayerNickname_1 == other.targetPlayerNickname_1))
      return false;
    if (!(this.payloadText_1 === other.payloadText_1))
      return false;
    if (!(this.answerText_1 == other.answerText_1))
      return false;
    if (!(this.isSelfInference_1 === other.isSelfInference_1))
      return false;
    if (!(this.timestamp_1 === other.timestamp_1))
      return false;
    return true;
  }
}
class ClientPlayerViewDto {
  constructor(playerId, role, phase, players, roundState, assignedQuestionsToAnswer, myQuestions, myAnswers, solvedSuspects, receivedPackages, publiclyRevealedPackages, solvedChallenges, mistakes, ordinaryMistakesUsed, baseMistakeAllowance, bonusMistakeAllowance, forfeitedAllowance, remainingMistakes, maximumMistakeAllowance, jokerRewardGranted, isOnLastChance, hasCorrectlyIdentifiedJoker, isEliminated, eliminationReason, winnerPlayerId, roomPin, hostPlayerId, isJoker, jokerCompleteDatabase, jokerLetter, jokerTarget, eligibleEliminationCount, collectivePenaltyServed, jokerStatus, gameWinnerType, gameEndReason, jokerReveal, pendingWill, publishedWills) {
    role = role === VOID ? PlayerRole$DETECTIVE$getInstance() : role;
    roundState = roundState === VOID ? null : roundState;
    assignedQuestionsToAnswer = assignedQuestionsToAnswer === VOID ? emptyList() : assignedQuestionsToAnswer;
    myQuestions = myQuestions === VOID ? emptyList() : myQuestions;
    myAnswers = myAnswers === VOID ? emptyList() : myAnswers;
    solvedSuspects = solvedSuspects === VOID ? emptyMap() : solvedSuspects;
    receivedPackages = receivedPackages === VOID ? emptyList() : receivedPackages;
    publiclyRevealedPackages = publiclyRevealedPackages === VOID ? emptyList() : publiclyRevealedPackages;
    solvedChallenges = solvedChallenges === VOID ? emptySet() : solvedChallenges;
    mistakes = mistakes === VOID ? 0 : mistakes;
    ordinaryMistakesUsed = ordinaryMistakesUsed === VOID ? 0 : ordinaryMistakesUsed;
    baseMistakeAllowance = baseMistakeAllowance === VOID ? 0 : baseMistakeAllowance;
    bonusMistakeAllowance = bonusMistakeAllowance === VOID ? 0 : bonusMistakeAllowance;
    forfeitedAllowance = forfeitedAllowance === VOID ? 0 : forfeitedAllowance;
    remainingMistakes = remainingMistakes === VOID ? 0 : remainingMistakes;
    maximumMistakeAllowance = maximumMistakeAllowance === VOID ? 0 : maximumMistakeAllowance;
    jokerRewardGranted = jokerRewardGranted === VOID ? false : jokerRewardGranted;
    isOnLastChance = isOnLastChance === VOID ? false : isOnLastChance;
    hasCorrectlyIdentifiedJoker = hasCorrectlyIdentifiedJoker === VOID ? false : hasCorrectlyIdentifiedJoker;
    isEliminated = isEliminated === VOID ? false : isEliminated;
    eliminationReason = eliminationReason === VOID ? null : eliminationReason;
    winnerPlayerId = winnerPlayerId === VOID ? null : winnerPlayerId;
    roomPin = roomPin === VOID ? '' : roomPin;
    hostPlayerId = hostPlayerId === VOID ? '' : hostPlayerId;
    isJoker = isJoker === VOID ? false : isJoker;
    jokerCompleteDatabase = jokerCompleteDatabase === VOID ? null : jokerCompleteDatabase;
    jokerLetter = jokerLetter === VOID ? null : jokerLetter;
    jokerTarget = jokerTarget === VOID ? 0 : jokerTarget;
    eligibleEliminationCount = eligibleEliminationCount === VOID ? 0 : eligibleEliminationCount;
    collectivePenaltyServed = collectivePenaltyServed === VOID ? false : collectivePenaltyServed;
    jokerStatus = jokerStatus === VOID ? 'ACTIVE' : jokerStatus;
    gameWinnerType = gameWinnerType === VOID ? 'NONE' : gameWinnerType;
    gameEndReason = gameEndReason === VOID ? null : gameEndReason;
    jokerReveal = jokerReveal === VOID ? null : jokerReveal;
    pendingWill = pendingWill === VOID ? null : pendingWill;
    publishedWills = publishedWills === VOID ? emptyList() : publishedWills;
    this.playerId_1 = playerId;
    this.role_1 = role;
    this.phase_1 = phase;
    this.players_1 = players;
    this.roundState_1 = roundState;
    this.assignedQuestionsToAnswer_1 = assignedQuestionsToAnswer;
    this.myQuestions_1 = myQuestions;
    this.myAnswers_1 = myAnswers;
    this.solvedSuspects_1 = solvedSuspects;
    this.receivedPackages_1 = receivedPackages;
    this.publiclyRevealedPackages_1 = publiclyRevealedPackages;
    this.solvedChallenges_1 = solvedChallenges;
    this.mistakes_1 = mistakes;
    this.ordinaryMistakesUsed_1 = ordinaryMistakesUsed;
    this.baseMistakeAllowance_1 = baseMistakeAllowance;
    this.bonusMistakeAllowance_1 = bonusMistakeAllowance;
    this.forfeitedAllowance_1 = forfeitedAllowance;
    this.remainingMistakes_1 = remainingMistakes;
    this.maximumMistakeAllowance_1 = maximumMistakeAllowance;
    this.jokerRewardGranted_1 = jokerRewardGranted;
    this.isOnLastChance_1 = isOnLastChance;
    this.hasCorrectlyIdentifiedJoker_1 = hasCorrectlyIdentifiedJoker;
    this.isEliminated_1 = isEliminated;
    this.eliminationReason_1 = eliminationReason;
    this.winnerPlayerId_1 = winnerPlayerId;
    this.roomPin_1 = roomPin;
    this.hostPlayerId_1 = hostPlayerId;
    this.isJoker_1 = isJoker;
    this.jokerCompleteDatabase_1 = jokerCompleteDatabase;
    this.jokerLetter_1 = jokerLetter;
    this.jokerTarget_1 = jokerTarget;
    this.eligibleEliminationCount_1 = eligibleEliminationCount;
    this.collectivePenaltyServed_1 = collectivePenaltyServed;
    this.jokerStatus_1 = jokerStatus;
    this.gameWinnerType_1 = gameWinnerType;
    this.gameEndReason_1 = gameEndReason;
    this.jokerReveal_1 = jokerReveal;
    this.pendingWill_1 = pendingWill;
    this.publishedWills_1 = publishedWills;
  }
  toString() {
    return 'ClientPlayerViewDto(' + 'playerId=' + this.playerId_1 + ', ' + 'role=' + this.role_1.toString() + ', ' + 'phase=' + this.phase_1.toString() + ', ' + 'players=' + toString_1(this.players_1) + ', ' + 'roundState=' + toString_0(this.roundState_1) + ', ' + 'assignedQuestionsToAnswer=' + toString_1(this.assignedQuestionsToAnswer_1) + ', ' + 'myQuestions=' + toString_1(this.myQuestions_1) + ', ' + 'myAnswers=' + toString_1(this.myAnswers_1) + ', ' + 'solvedSuspects=' + toString_1(this.solvedSuspects_1) + ', ' + 'receivedPackages=' + toString_1(this.receivedPackages_1) + ', ' + 'publiclyRevealedPackages=' + toString_1(this.publiclyRevealedPackages_1) + ', ' + 'solvedChallenges=' + toString_1(this.solvedChallenges_1) + ', ' + 'mistakes=' + this.mistakes_1 + ', ' + 'ordinaryMistakesUsed=' + this.ordinaryMistakesUsed_1 + ', ' + 'baseMistakeAllowance=' + this.baseMistakeAllowance_1 + ', ' + 'bonusMistakeAllowance=' + this.bonusMistakeAllowance_1 + ', ' + 'forfeitedAllowance=' + this.forfeitedAllowance_1 + ', ' + 'remainingMistakes=' + this.remainingMistakes_1 + ', ' + 'maximumMistakeAllowance=' + this.maximumMistakeAllowance_1 + ', ' + 'jokerRewardGranted=' + this.jokerRewardGranted_1 + ', ' + 'isOnLastChance=' + this.isOnLastChance_1 + ', ' + 'hasCorrectlyIdentifiedJoker=' + this.hasCorrectlyIdentifiedJoker_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ', ' + 'eliminationReason=' + toString_0(this.eliminationReason_1) + ', ' + 'winnerPlayerId=' + this.winnerPlayerId_1 + ', ' + 'roomPin=' + this.roomPin_1 + ', ' + 'hostPlayerId=' + this.hostPlayerId_1 + ', ' + 'isJoker=' + this.isJoker_1 + ', ' + 'jokerCompleteDatabase=' + toString_0(this.jokerCompleteDatabase_1) + ', ' + 'jokerLetter=' + toString_0(this.jokerLetter_1) + ', ' + 'jokerTarget=' + this.jokerTarget_1 + ', ' + 'eligibleEliminationCount=' + this.eligibleEliminationCount_1 + ', ' + 'collectivePenaltyServed=' + this.collectivePenaltyServed_1 + ', ' + 'jokerStatus=' + this.jokerStatus_1 + ', ' + 'gameWinnerType=' + this.gameWinnerType_1 + ', ' + 'gameEndReason=' + this.gameEndReason_1 + ', ' + 'jokerReveal=' + toString_0(this.jokerReveal_1) + ', ' + 'pendingWill=' + toString_0(this.pendingWill_1) + ', ' + 'publishedWills=' + toString_1(this.publishedWills_1) + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.playerId_1);
    result = imul_0(result, 31) + this.role_1.hashCode() | 0;
    result = imul_0(result, 31) + this.phase_1.hashCode() | 0;
    result = imul_0(result, 31) + hashCode(this.players_1) | 0;
    result = imul_0(result, 31) + (this.roundState_1 == null ? 0 : this.roundState_1.hashCode()) | 0;
    result = imul_0(result, 31) + hashCode(this.assignedQuestionsToAnswer_1) | 0;
    result = imul_0(result, 31) + hashCode(this.myQuestions_1) | 0;
    result = imul_0(result, 31) + hashCode(this.myAnswers_1) | 0;
    result = imul_0(result, 31) + hashCode(this.solvedSuspects_1) | 0;
    result = imul_0(result, 31) + hashCode(this.receivedPackages_1) | 0;
    result = imul_0(result, 31) + hashCode(this.publiclyRevealedPackages_1) | 0;
    result = imul_0(result, 31) + hashCode(this.solvedChallenges_1) | 0;
    result = imul_0(result, 31) + this.mistakes_1 | 0;
    result = imul_0(result, 31) + this.ordinaryMistakesUsed_1 | 0;
    result = imul_0(result, 31) + this.baseMistakeAllowance_1 | 0;
    result = imul_0(result, 31) + this.bonusMistakeAllowance_1 | 0;
    result = imul_0(result, 31) + this.forfeitedAllowance_1 | 0;
    result = imul_0(result, 31) + this.remainingMistakes_1 | 0;
    result = imul_0(result, 31) + this.maximumMistakeAllowance_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.jokerRewardGranted_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isOnLastChance_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.hasCorrectlyIdentifiedJoker_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    result = imul_0(result, 31) + (this.eliminationReason_1 == null ? 0 : this.eliminationReason_1.hashCode()) | 0;
    result = imul_0(result, 31) + (this.winnerPlayerId_1 == null ? 0 : getStringHashCode(this.winnerPlayerId_1)) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.roomPin_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.hostPlayerId_1) | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isJoker_1) | 0;
    result = imul_0(result, 31) + (this.jokerCompleteDatabase_1 == null ? 0 : this.jokerCompleteDatabase_1.hashCode()) | 0;
    result = imul_0(result, 31) + (this.jokerLetter_1 == null ? 0 : this.jokerLetter_1.hashCode()) | 0;
    result = imul_0(result, 31) + this.jokerTarget_1 | 0;
    result = imul_0(result, 31) + this.eligibleEliminationCount_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.collectivePenaltyServed_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.jokerStatus_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.gameWinnerType_1) | 0;
    result = imul_0(result, 31) + (this.gameEndReason_1 == null ? 0 : getStringHashCode(this.gameEndReason_1)) | 0;
    result = imul_0(result, 31) + (this.jokerReveal_1 == null ? 0 : this.jokerReveal_1.hashCode()) | 0;
    result = imul_0(result, 31) + (this.pendingWill_1 == null ? 0 : this.pendingWill_1.hashCode()) | 0;
    result = imul_0(result, 31) + hashCode(this.publishedWills_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ClientPlayerViewDto))
      return false;
    if (!(this.playerId_1 === other.playerId_1))
      return false;
    if (!this.role_1.equals(other.role_1))
      return false;
    if (!this.phase_1.equals(other.phase_1))
      return false;
    if (!equals(this.players_1, other.players_1))
      return false;
    if (!equals(this.roundState_1, other.roundState_1))
      return false;
    if (!equals(this.assignedQuestionsToAnswer_1, other.assignedQuestionsToAnswer_1))
      return false;
    if (!equals(this.myQuestions_1, other.myQuestions_1))
      return false;
    if (!equals(this.myAnswers_1, other.myAnswers_1))
      return false;
    if (!equals(this.solvedSuspects_1, other.solvedSuspects_1))
      return false;
    if (!equals(this.receivedPackages_1, other.receivedPackages_1))
      return false;
    if (!equals(this.publiclyRevealedPackages_1, other.publiclyRevealedPackages_1))
      return false;
    if (!equals(this.solvedChallenges_1, other.solvedChallenges_1))
      return false;
    if (!(this.mistakes_1 === other.mistakes_1))
      return false;
    if (!(this.ordinaryMistakesUsed_1 === other.ordinaryMistakesUsed_1))
      return false;
    if (!(this.baseMistakeAllowance_1 === other.baseMistakeAllowance_1))
      return false;
    if (!(this.bonusMistakeAllowance_1 === other.bonusMistakeAllowance_1))
      return false;
    if (!(this.forfeitedAllowance_1 === other.forfeitedAllowance_1))
      return false;
    if (!(this.remainingMistakes_1 === other.remainingMistakes_1))
      return false;
    if (!(this.maximumMistakeAllowance_1 === other.maximumMistakeAllowance_1))
      return false;
    if (!(this.jokerRewardGranted_1 === other.jokerRewardGranted_1))
      return false;
    if (!(this.isOnLastChance_1 === other.isOnLastChance_1))
      return false;
    if (!(this.hasCorrectlyIdentifiedJoker_1 === other.hasCorrectlyIdentifiedJoker_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    if (!equals(this.eliminationReason_1, other.eliminationReason_1))
      return false;
    if (!(this.winnerPlayerId_1 == other.winnerPlayerId_1))
      return false;
    if (!(this.roomPin_1 === other.roomPin_1))
      return false;
    if (!(this.hostPlayerId_1 === other.hostPlayerId_1))
      return false;
    if (!(this.isJoker_1 === other.isJoker_1))
      return false;
    if (!equals(this.jokerCompleteDatabase_1, other.jokerCompleteDatabase_1))
      return false;
    if (!equals(this.jokerLetter_1, other.jokerLetter_1))
      return false;
    if (!(this.jokerTarget_1 === other.jokerTarget_1))
      return false;
    if (!(this.eligibleEliminationCount_1 === other.eligibleEliminationCount_1))
      return false;
    if (!(this.collectivePenaltyServed_1 === other.collectivePenaltyServed_1))
      return false;
    if (!(this.jokerStatus_1 === other.jokerStatus_1))
      return false;
    if (!(this.gameWinnerType_1 === other.gameWinnerType_1))
      return false;
    if (!(this.gameEndReason_1 == other.gameEndReason_1))
      return false;
    if (!equals(this.jokerReveal_1, other.jokerReveal_1))
      return false;
    if (!equals(this.pendingWill_1, other.pendingWill_1))
      return false;
    if (!equals(this.publishedWills_1, other.publishedWills_1))
      return false;
    return true;
  }
}
class ChatMessageDto {
  constructor(id, senderId, senderNickname, senderAvatarId, recipientId, text, timestamp) {
    recipientId = recipientId === VOID ? null : recipientId;
    this.id_1 = id;
    this.senderId_1 = senderId;
    this.senderNickname_1 = senderNickname;
    this.senderAvatarId_1 = senderAvatarId;
    this.recipientId_1 = recipientId;
    this.text_1 = text;
    this.timestamp_1 = timestamp;
  }
  toString() {
    return 'ChatMessageDto(' + 'id=' + this.id_1 + ', ' + 'senderId=' + this.senderId_1 + ', ' + 'senderNickname=' + this.senderNickname_1 + ', ' + 'senderAvatarId=' + this.senderAvatarId_1 + ', ' + 'recipientId=' + this.recipientId_1 + ', ' + 'text=' + this.text_1 + ', ' + 'timestamp=' + this.timestamp_1.toString() + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.id_1);
    result = imul_0(result, 31) + getStringHashCode(this.senderId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.senderNickname_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.senderAvatarId_1) | 0;
    result = imul_0(result, 31) + (this.recipientId_1 == null ? 0 : getStringHashCode(this.recipientId_1)) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.text_1) | 0;
    result = imul_0(result, 31) + getBigIntHashCode(this.timestamp_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ChatMessageDto))
      return false;
    if (!(this.id_1 === other.id_1))
      return false;
    if (!(this.senderId_1 === other.senderId_1))
      return false;
    if (!(this.senderNickname_1 === other.senderNickname_1))
      return false;
    if (!(this.senderAvatarId_1 === other.senderAvatarId_1))
      return false;
    if (!(this.recipientId_1 == other.recipientId_1))
      return false;
    if (!(this.text_1 === other.text_1))
      return false;
    if (!(this.timestamp_1 === other.timestamp_1))
      return false;
    return true;
  }
}
class ServerPacket {}
class ServerPacket$RoomJoined extends ServerPacket {}
class ServerPacket$StateSync extends ServerPacket {}
class ServerPacket$GuessResponse extends ServerPacket {
  constructor(messageId, timestamp, challengeType, isCorrect, currentMistakes, isEliminated, message) {
    super();
    this.messageId_1 = messageId;
    this.timestamp_1 = timestamp;
    this.challengeType_1 = challengeType;
    this.isCorrect_1 = isCorrect;
    this.currentMistakes_1 = currentMistakes;
    this.isEliminated_1 = isEliminated;
    this.message_1 = message;
  }
  toString() {
    return 'GuessResponse(' + 'messageId=' + this.messageId_1 + ', ' + 'timestamp=' + this.timestamp_1.toString() + ', ' + 'challengeType=' + this.challengeType_1.toString() + ', ' + 'isCorrect=' + this.isCorrect_1 + ', ' + 'currentMistakes=' + this.currentMistakes_1 + ', ' + 'isEliminated=' + this.isEliminated_1 + ', ' + 'message=' + this.message_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.messageId_1);
    result = imul_0(result, 31) + getBigIntHashCode(this.timestamp_1) | 0;
    result = imul_0(result, 31) + this.challengeType_1.hashCode() | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isCorrect_1) | 0;
    result = imul_0(result, 31) + this.currentMistakes_1 | 0;
    result = imul_0(result, 31) + getBooleanHashCode(this.isEliminated_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.message_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ServerPacket$GuessResponse))
      return false;
    if (!(this.messageId_1 === other.messageId_1))
      return false;
    if (!(this.timestamp_1 === other.timestamp_1))
      return false;
    if (!this.challengeType_1.equals(other.challengeType_1))
      return false;
    if (!(this.isCorrect_1 === other.isCorrect_1))
      return false;
    if (!(this.currentMistakes_1 === other.currentMistakes_1))
      return false;
    if (!(this.isEliminated_1 === other.isEliminated_1))
      return false;
    if (!(this.message_1 === other.message_1))
      return false;
    return true;
  }
}
class ServerPacket$JokerIdentificationResponse extends ServerPacket {
  constructor(messageId, timestamp, result, message) {
    super();
    this.messageId_1 = messageId;
    this.timestamp_1 = timestamp;
    this.result_1 = result;
    this.message_1 = message;
  }
  toString() {
    return 'JokerIdentificationResponse(' + 'messageId=' + this.messageId_1 + ', ' + 'timestamp=' + this.timestamp_1.toString() + ', ' + 'result=' + toString_1(this.result_1) + ', ' + 'message=' + this.message_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.messageId_1);
    result = imul_0(result, 31) + getBigIntHashCode(this.timestamp_1) | 0;
    result = imul_0(result, 31) + hashCode(this.result_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.message_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ServerPacket$JokerIdentificationResponse))
      return false;
    if (!(this.messageId_1 === other.messageId_1))
      return false;
    if (!(this.timestamp_1 === other.timestamp_1))
      return false;
    if (!equals(this.result_1, other.result_1))
      return false;
    if (!(this.message_1 === other.message_1))
      return false;
    return true;
  }
}
class ServerPacket$RoundAdvanced extends ServerPacket {
  constructor(messageId, timestamp, roundState, eliminatedPlayerIds) {
    eliminatedPlayerIds = eliminatedPlayerIds === VOID ? emptyList() : eliminatedPlayerIds;
    super();
    this.messageId_1 = messageId;
    this.timestamp_1 = timestamp;
    this.roundState_1 = roundState;
    this.eliminatedPlayerIds_1 = eliminatedPlayerIds;
  }
  toString() {
    return 'RoundAdvanced(' + 'messageId=' + this.messageId_1 + ', ' + 'timestamp=' + this.timestamp_1.toString() + ', ' + 'roundState=' + this.roundState_1.toString() + ', ' + 'eliminatedPlayerIds=' + toString_1(this.eliminatedPlayerIds_1) + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.messageId_1);
    result = imul_0(result, 31) + getBigIntHashCode(this.timestamp_1) | 0;
    result = imul_0(result, 31) + this.roundState_1.hashCode() | 0;
    result = imul_0(result, 31) + hashCode(this.eliminatedPlayerIds_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ServerPacket$RoundAdvanced))
      return false;
    if (!(this.messageId_1 === other.messageId_1))
      return false;
    if (!(this.timestamp_1 === other.timestamp_1))
      return false;
    if (!this.roundState_1.equals(other.roundState_1))
      return false;
    if (!equals(this.eliminatedPlayerIds_1, other.eliminatedPlayerIds_1))
      return false;
    return true;
  }
}
class ServerPacket$PackageRevealed extends ServerPacket {}
class ServerPacket$WillPublished extends ServerPacket {}
class ServerPacket$ChatDelivered extends ServerPacket {}
class ServerPacket$TypingDelivered extends ServerPacket {}
class ServerPacket$Error extends ServerPacket {}
class ServerPacket$HeartbeatAck extends ServerPacket {}
class WireEncoding {
  encodeView_egqj4v_k$(view, chat) {
    var privateToJoker = view.isJoker_1 || view.phase_1.equals(GamePhase$FINISHED$getInstance());
    var tmp = to('playerId', view.playerId_1);
    var tmp_0 = to('phase', view.phase_1.name_1);
    var tmp_1 = to('roomPin', view.roomPin_1);
    var tmp_2 = to('hostPlayerId', view.hostPlayerId_1);
    // Inline function 'kotlin.collections.map' call
    var this_0 = view.players_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
    var _iterator__ex2g4s = this_0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var item = _iterator__ex2g4s.next_20eer_k$();
      var tmp_3 = to('id', item.id_1);
      var tmp_4 = to('nickname', item.nickname_1);
      var tmp_5 = to('avatarId', item.avatarId_1);
      var tmp_6 = to('isReady', item.isReady_1);
      var tmp_7 = to('isConnected', item.isConnected_1);
      var tmp_8 = to('isEliminated', item.isEliminated_1);
      var tmp_9 = to('solvedChallengesCount', item.solvedChallengesCount_1);
      var tmp_10 = to('mistakes', item.mistakes_1);
      var tmp_11 = to('role', item.role_1.name_1 === 'JOKER' && privateToJoker ? 'JOKER' : 'DETECTIVE');
      var tmp0_safe_receiver = item.eliminationReason_1;
      var tmp$ret$2 = linkedMapOf([tmp_3, tmp_4, tmp_5, tmp_6, tmp_7, tmp_8, tmp_9, tmp_10, tmp_11, to('eliminationReason', tmp0_safe_receiver == null ? null : tmp0_safe_receiver.name_1), to('hasPublicPackage', item.hasPublicPackage_1)]);
      destination.add_utx5q5_k$(tmp$ret$2);
    }
    var tmp_12 = to('players', destination);
    var tmp0_safe_receiver_0 = view.roundState_1;
    var tmp_13;
    if (tmp0_safe_receiver_0 == null) {
      tmp_13 = null;
    } else {
      // Inline function 'kotlin.let' call
      tmp_13 = linkedMapOf([to('currentRound', tmp0_safe_receiver_0.currentRound_1.name_1), to('originalPlayerCount', tmp0_safe_receiver_0.originalPlayerCount_1), to('durationMinutes', tmp0_safe_receiver_0.durationMinutes_1), to('durationMillis', tmp0_safe_receiver_0.durationMillis_1), to('startedAtEpochMillis', tmp0_safe_receiver_0.startedAtEpochMillis_1), to('deadlineEpochMillis', tmp0_safe_receiver_0.deadlineEpochMillis_1), to('isResolved', tmp0_safe_receiver_0.isResolved_1)]);
    }
    var tmp_14 = to('roundState', tmp_13);
    // Inline function 'kotlin.collections.map' call
    var this_1 = view.assignedQuestionsToAnswer_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_1, 10));
    var _iterator__ex2g4s_0 = this_1.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
      var item_0 = _iterator__ex2g4s_0.next_20eer_k$();
      var tmp$ret$7 = linkedMapOf([to('id', item_0.id_1), to('text', item_0.text_1)]);
      destination_0.add_utx5q5_k$(tmp$ret$7);
    }
    var tmp_15 = to('assignedQuestionsToAnswer', destination_0);
    // Inline function 'kotlin.collections.map' call
    var this_2 = view.myQuestions_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_1 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_2, 10));
    var _iterator__ex2g4s_1 = this_2.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
      var item_1 = _iterator__ex2g4s_1.next_20eer_k$();
      var tmp$ret$10 = linkedMapOf([to('text', item_1.text_1)]);
      destination_1.add_utx5q5_k$(tmp$ret$10);
    }
    var tmp_16 = to('myQuestions', destination_1);
    // Inline function 'kotlin.collections.map' call
    var this_3 = view.myAnswers_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_2 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_3, 10));
    var _iterator__ex2g4s_2 = this_3.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
      var item_2 = _iterator__ex2g4s_2.next_20eer_k$();
      var tmp$ret$13 = linkedMapOf([to('questionText', item_2.questionText_1), to('answerText', item_2.answerText_1)]);
      destination_2.add_utx5q5_k$(tmp$ret$13);
    }
    var tmp_17 = to('myAnswers', destination_2);
    var tmp_18 = to('solvedSuspects', view.solvedSuspects_1);
    // Inline function 'kotlin.collections.map' call
    var this_4 = view.receivedPackages_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_3 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_4, 10));
    var _iterator__ex2g4s_3 = this_4.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
      var item_3 = _iterator__ex2g4s_3.next_20eer_k$();
      var tmp$ret$16 = linkedMapOf([to('id', item_3.id_1), to('questions', item_3.questions_1), to('answers', item_3.answers_1)]);
      destination_3.add_utx5q5_k$(tmp$ret$16);
    }
    var tmp_19 = to('receivedPackages', destination_3);
    // Inline function 'kotlin.collections.map' call
    var this_5 = view.publiclyRevealedPackages_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_4 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_5, 10));
    var _iterator__ex2g4s_4 = this_5.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_4.hasNext_bitz1p_k$()) {
      var item_4 = _iterator__ex2g4s_4.next_20eer_k$();
      var tmp$ret$19 = WireEncoding$instance.encodePublicPackage_siv23l_k$(item_4);
      destination_4.add_utx5q5_k$(tmp$ret$19);
    }
    var tmp_20 = to('publiclyRevealedPackages', destination_4);
    // Inline function 'kotlin.collections.map' call
    var this_6 = view.solvedChallenges_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_5 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_6, 10));
    var _iterator__ex2g4s_5 = this_6.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_5.hasNext_bitz1p_k$()) {
      var item_5 = _iterator__ex2g4s_5.next_20eer_k$();
      var tmp$ret$22 = item_5.name_1;
      destination_5.add_utx5q5_k$(tmp$ret$22);
    }
    var tmp_21 = to('solvedChallenges', destination_5);
    var tmp_22 = to('mistakes', view.mistakes_1);
    var tmp_23 = to('ordinaryMistakesUsed', view.ordinaryMistakesUsed_1);
    var tmp_24 = to('baseMistakeAllowance', view.baseMistakeAllowance_1);
    var tmp_25 = to('bonusMistakeAllowance', view.bonusMistakeAllowance_1);
    var tmp_26 = to('forfeitedAllowance', view.forfeitedAllowance_1);
    var tmp_27 = to('remainingMistakes', view.remainingMistakes_1);
    var tmp_28 = to('maximumMistakeAllowance', view.maximumMistakeAllowance_1);
    var tmp_29 = to('jokerRewardGranted', view.jokerRewardGranted_1);
    var tmp_30 = to('isOnLastChance', view.isOnLastChance_1);
    var tmp_31 = to('hasCorrectlyIdentifiedJoker', view.hasCorrectlyIdentifiedJoker_1);
    var tmp_32 = to('isEliminated', view.isEliminated_1);
    var tmp1_safe_receiver = view.eliminationReason_1;
    var tmp_33 = to('eliminationReason', tmp1_safe_receiver == null ? null : tmp1_safe_receiver.name_1);
    var tmp_34 = to('winnerPlayerId', view.winnerPlayerId_1);
    var tmp_35 = to('gameWinnerType', view.gameWinnerType_1);
    var tmp_36 = to('gameEndReason', view.gameEndReason_1);
    // Inline function 'kotlin.collections.map' call
    var this_7 = view.publishedWills_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination_6 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_7, 10));
    var _iterator__ex2g4s_6 = this_7.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_6.hasNext_bitz1p_k$()) {
      var item_6 = _iterator__ex2g4s_6.next_20eer_k$();
      var tmp$ret$25 = linkedMapOf([to('id', item_6.id_1), to('playerId', item_6.playerId_1), to('playerNickname', item_6.playerNickname_1), to('willType', item_6.willType_1), to('targetPlayerId', item_6.targetPlayerId_1), to('payloadText', item_6.payloadText_1), to('answerText', item_6.answerText_1), to('timestamp', item_6.timestamp_1)]);
      destination_6.add_utx5q5_k$(tmp$ret$25);
    }
    var tmp_37 = to('publishedWills', destination_6);
    var tmp2_safe_receiver = view.pendingWill_1;
    var tmp_38;
    if (tmp2_safe_receiver == null) {
      tmp_38 = null;
    } else {
      // Inline function 'kotlin.let' call
      tmp_38 = linkedMapOf([to('playerId', tmp2_safe_receiver.playerId_1), to('deadlineSeconds', tmp2_safe_receiver.deadlineSeconds_1)]);
    }
    var tmp_39 = to('pendingWill', tmp_38);
    var tmp_40 = to('isJoker', view.isJoker_1);
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination_7 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(chat, 10));
    var _iterator__ex2g4s_7 = chat.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_7.hasNext_bitz1p_k$()) {
      var item_7 = _iterator__ex2g4s_7.next_20eer_k$();
      var tmp$ret$30 = WireEncoding$instance.encodeChat_a4tj0q_k$(item_7);
      destination_7.add_utx5q5_k$(tmp$ret$30);
    }
    var out = linkedMapOf([tmp, tmp_0, tmp_1, tmp_2, tmp_12, tmp_14, tmp_15, tmp_16, tmp_17, tmp_18, tmp_19, tmp_20, tmp_21, tmp_22, tmp_23, tmp_24, tmp_25, tmp_26, tmp_27, tmp_28, tmp_29, tmp_30, tmp_31, tmp_32, tmp_33, tmp_34, tmp_35, tmp_36, tmp_37, tmp_39, tmp_40, to('chatMessages', destination_7)]);
    if (view.isJoker_1) {
      var letter = view.jokerLetter_1;
      var tmp2 = 'jokerLetter';
      var tmp_41;
      if (letter == null) {
        tmp_41 = null;
      } else {
        // Inline function 'kotlin.let' call
        tmp_41 = linkedMapOf([to('recipientId', letter.recipientId_1), to('recipientNickname', letter.recipientNickname_1), to('roomPin', letter.roomPin_1), to('jokerTarget', letter.jokerTarget_1), to('issuedAtEpochMillis', letter.issuedAtEpochMillis_1)]);
      }
      // Inline function 'kotlin.collections.set' call
      var value = tmp_41;
      out.put_4fpzoq_k$(tmp2, value);
      var tmp2_0 = 'jokerCompleteDatabase';
      var tmp4_safe_receiver = view.jokerCompleteDatabase_1;
      var tmp_42;
      if (tmp4_safe_receiver == null) {
        tmp_42 = null;
      } else {
        // Inline function 'kotlin.let' call
        // Inline function 'kotlin.collections.map' call
        var this_8 = tmp4_safe_receiver.allQuestions_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination_8 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_8, 10));
        var _iterator__ex2g4s_8 = this_8.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_8.hasNext_bitz1p_k$()) {
          var item_8 = _iterator__ex2g4s_8.next_20eer_k$();
          var tmp$ret$38 = linkedMapOf([to('id', item_8.id_1), to('authorId', item_8.authorId_1), to('authorNickname', item_8.authorNickname_1), to('text', item_8.text_1)]);
          destination_8.add_utx5q5_k$(tmp$ret$38);
        }
        var tmp_43 = to('allQuestions', destination_8);
        // Inline function 'kotlin.collections.map' call
        var this_9 = tmp4_safe_receiver.allAnswers_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination_9 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_9, 10));
        var _iterator__ex2g4s_9 = this_9.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_9.hasNext_bitz1p_k$()) {
          var item_9 = _iterator__ex2g4s_9.next_20eer_k$();
          var tmp$ret$41 = linkedMapOf([to('id', item_9.id_1), to('questionId', item_9.questionId_1), to('answererId', item_9.answererId_1), to('answererNickname', item_9.answererNickname_1), to('text', item_9.text_1)]);
          destination_9.add_utx5q5_k$(tmp$ret$41);
        }
        var tmp_44 = to('allAnswers', destination_9);
        // Inline function 'kotlin.collections.map' call
        var this_10 = tmp4_safe_receiver.allPackages_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination_10 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_10, 10));
        var _iterator__ex2g4s_10 = this_10.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_10.hasNext_bitz1p_k$()) {
          var item_10 = _iterator__ex2g4s_10.next_20eer_k$();
          var tmp$ret$44 = linkedMapOf([to('id', item_10.id_1), to('authorId', item_10.authorId_1), to('authorNickname', item_10.authorNickname_1), to('answererId', item_10.answererId_1), to('answererNickname', item_10.answererNickname_1), to('recipientIds', toList_0(item_10.recipientIds_1)), to('questions', item_10.questions_1), to('answers', item_10.answers_1)]);
          destination_10.add_utx5q5_k$(tmp$ret$44);
        }
        tmp_42 = linkedMapOf([tmp_43, tmp_44, to('allPackages', destination_10)]);
      }
      // Inline function 'kotlin.collections.set' call
      var value_0 = tmp_42;
      out.put_4fpzoq_k$(tmp2_0, value_0);
    }
    var tmp2_1 = 'jokerTarget';
    // Inline function 'kotlin.collections.set' call
    var value_1 = view.jokerTarget_1;
    out.put_4fpzoq_k$(tmp2_1, value_1);
    var tmp2_2 = 'eligibleEliminationCount';
    // Inline function 'kotlin.collections.set' call
    var value_2 = view.eligibleEliminationCount_1;
    out.put_4fpzoq_k$(tmp2_2, value_2);
    var tmp2_3 = 'collectivePenaltyServed';
    // Inline function 'kotlin.collections.set' call
    var value_3 = view.collectivePenaltyServed_1;
    out.put_4fpzoq_k$(tmp2_3, value_3);
    if (privateToJoker) {
      var tmp2_4 = 'jokerReveal';
      var tmp5_safe_receiver = view.jokerReveal_1;
      var tmp_45;
      if (tmp5_safe_receiver == null) {
        tmp_45 = null;
      } else {
        // Inline function 'kotlin.let' call
        tmp_45 = linkedMapOf([to('jokerPlayerId', tmp5_safe_receiver.jokerPlayerId_1), to('jokerTarget', tmp5_safe_receiver.jokerTarget_1), to('eligibleEliminationCount', tmp5_safe_receiver.eligibleEliminationCount_1), to('jokerWon', tmp5_safe_receiver.jokerWon_1)]);
      }
      // Inline function 'kotlin.collections.set' call
      var value_4 = tmp_45;
      out.put_4fpzoq_k$(tmp2_4, value_4);
    }
    return out;
  }
  encodeChat_a4tj0q_k$(message) {
    return linkedMapOf([to('id', message.id_1), to('senderId', message.senderId_1), to('senderNickname', message.senderNickname_1), to('recipientId', message.recipientId_1), to('text', message.text_1), to('timestamp', message.timestamp_1)]);
  }
  encodePublicPackage_siv23l_k$(pkg) {
    return linkedMapOf([to('packageId', pkg.packageId_1), to('eliminatedPlayerId', pkg.eliminatedPlayerId_1), to('eliminatedPlayerNickname', pkg.eliminatedPlayerNickname_1), to('authorNickname', pkg.authorNickname_1), to('answererNickname', pkg.answererNickname_1), to('questions', pkg.questions_1), to('answers', pkg.answers_1), to('revealedAtEpochMillis', pkg.revealedAtEpochMillis_1)]);
  }
  encodeEvent_7wp9k5_k$(packet) {
    var tmp;
    if (packet instanceof ServerPacket$StateSync) {
      tmp = linkedMapOf([to('type', 'stateSync')]);
    } else {
      if (packet instanceof ServerPacket$RoomJoined) {
        tmp = linkedMapOf([to('type', 'roomJoined'), to('playerId', packet.assignedPlayerId_1), to('hostPlayerId', packet.hostPlayerId_1)]);
      } else {
        if (packet instanceof ServerPacket$GuessResponse) {
          tmp = linkedMapOf([to('type', 'guess'), to('challengeType', packet.challengeType_1.name_1), to('isCorrect', packet.isCorrect_1), to('currentMistakes', packet.currentMistakes_1), to('isEliminated', packet.isEliminated_1), to('message', packet.message_1)]);
        } else {
          if (packet instanceof ServerPacket$JokerIdentificationResponse) {
            var tmp_0 = to('type', 'jokerIdentification');
            var r = packet.result_1;
            var tmp_1;
            if (r instanceof JokerIdentificationResult$Correct) {
              tmp_1 = 'CORRECT';
            } else {
              if (r instanceof JokerIdentificationResult$IncorrectFirst) {
                tmp_1 = 'INCORRECT_FIRST';
              } else {
                if (r instanceof JokerIdentificationResult$IncorrectSecondEliminated) {
                  tmp_1 = 'INCORRECT_SECOND_ELIMINATED';
                } else {
                  if (r instanceof JokerIdentificationResult$InvalidSubmission) {
                    tmp_1 = 'INVALID';
                  } else {
                    throwNoWhenBranchMatchedException(r);
                  }
                }
              }
            }
            tmp = linkedMapOf([tmp_0, to('result', tmp_1), to('message', packet.message_1)]);
          } else {
            if (packet instanceof ServerPacket$RoundAdvanced) {
              tmp = linkedMapOf([to('type', 'roundAdvanced'), to('round', packet.roundState_1.currentRound_1.name_1), to('deadlineEpochMillis', packet.roundState_1.deadlineEpochMillis_1), to('eliminatedPlayerIds', packet.eliminatedPlayerIds_1)]);
            } else {
              if (packet instanceof ServerPacket$PackageRevealed) {
                tmp = linkedMapOf([to('type', 'packageRevealed'), to('package', this.encodePublicPackage_siv23l_k$(packet.revealedPackage_1))]);
              } else {
                if (packet instanceof ServerPacket$WillPublished) {
                  tmp = linkedMapOf([to('type', 'willPublished'), to('willId', packet.will_1.id_1), to('playerId', packet.will_1.playerId_1), to('willType', packet.will_1.willType_1)]);
                } else {
                  if (packet instanceof ServerPacket$ChatDelivered) {
                    tmp = plus_0(this.encodeChat_a4tj0q_k$(packet.message_1), mapOf(to('type', 'chat')));
                  } else {
                    if (packet instanceof ServerPacket$TypingDelivered) {
                      tmp = linkedMapOf([to('type', 'typing'), to('senderId', packet.typing_1.senderId_1), to('recipientId', packet.typing_1.recipientId_1), to('isTyping', packet.typing_1.isTyping_1)]);
                    } else {
                      if (packet instanceof ServerPacket$HeartbeatAck) {
                        tmp = linkedMapOf([to('type', 'heartbeatAck')]);
                      } else {
                        if (packet instanceof ServerPacket$Error) {
                          tmp = linkedMapOf([to('type', 'error'), to('code', packet.code_1), to('message', packet.message_1)]);
                        } else {
                          throwNoWhenBranchMatchedException(packet);
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
    return tmp;
  }
}
class RawAssignment {
  constructor(packageId, authorId, answererId, recipientId) {
    this.packageId_1 = packageId;
    this.authorId_1 = authorId;
    this.answererId_1 = answererId;
    this.recipientId_1 = recipientId;
  }
  get_recipientIds_pgdl48_k$() {
    return setOf(this.recipientId_1);
  }
  toString() {
    return 'RawAssignment(' + 'packageId=' + this.packageId_1 + ', ' + 'authorId=' + this.authorId_1 + ', ' + 'answererId=' + this.answererId_1 + ', ' + 'recipientId=' + this.recipientId_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.packageId_1);
    result = imul_0(result, 31) + getStringHashCode(this.authorId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.answererId_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.recipientId_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof RawAssignment))
      return false;
    if (!(this.packageId_1 === other.packageId_1))
      return false;
    if (!(this.authorId_1 === other.authorId_1))
      return false;
    if (!(this.answererId_1 === other.answererId_1))
      return false;
    if (!(this.recipientId_1 === other.recipientId_1))
      return false;
    return true;
  }
}
class AssignmentSolver {
  constructor(maxAttempts) {
    maxAttempts = maxAttempts === VOID ? 200 : maxAttempts;
    this.maxAttempts_1 = maxAttempts;
  }
  solve_tcjccg_k$(playerIds, random) {
    // Inline function 'kotlin.require' call
    if (!(playerIds.get_size_woubt6_k$() >= 4)) {
      var message = 'Minimum 4 players required, got ' + playerIds.get_size_woubt6_k$();
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
    }
    // Inline function 'kotlin.require' call
    if (!(playerIds.get_size_woubt6_k$() <= 20)) {
      var message_0 = 'Maximum 20 players allowed in V1, got ' + playerIds.get_size_woubt6_k$();
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message_0));
    }
    // Inline function 'kotlin.require' call
    if (!((playerIds.get_size_woubt6_k$() % 2 | 0) === 0)) {
      var message_1 = 'Player count must be even, got ' + playerIds.get_size_woubt6_k$();
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message_1));
    }
    var n = playerIds.get_size_woubt6_k$();
    var inductionVariable = 1;
    var last = this.maxAttempts_1;
    if (inductionVariable <= last)
      $l$loop: do {
        var attempt = inductionVariable;
        inductionVariable = inductionVariable + 1 | 0;
        var tmp0_elvis_lhs = AssignmentSolver$generateDerangement(this, playerIds, random);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          continue $l$loop;
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var answerers = tmp;
        // Inline function 'kotlin.collections.map' call
        var this_0 = get_indices(playerIds);
        // Inline function 'kotlin.collections.mapTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
        var inductionVariable_0 = this_0.first_1;
        var last_0 = this_0.last_1;
        if (inductionVariable_0 <= last_0)
          do {
            var item = inductionVariable_0;
            inductionVariable_0 = inductionVariable_0 + 1 | 0;
            var i = item;
            var tmp$ret$8 = to(playerIds.get_c1px32_k$(i), answerers.get_c1px32_k$(i));
            destination.add_utx5q5_k$(tmp$ret$8);
          }
           while (!(item === last_0));
        var candidatePackages = destination;
        var recipients = AssignmentSolver$assignRecipients(this, playerIds, candidatePackages, random);
        if (!(recipients == null)) {
          // Inline function 'kotlin.collections.map' call
          var this_1 = get_indices(candidatePackages);
          // Inline function 'kotlin.collections.mapTo' call
          var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_1, 10));
          var inductionVariable_1 = this_1.first_1;
          var last_1 = this_1.last_1;
          if (inductionVariable_1 <= last_1)
            do {
              var item_0 = inductionVariable_1;
              inductionVariable_1 = inductionVariable_1 + 1 | 0;
              var i_0 = item_0;
              var _destruct__k2r9zo = candidatePackages.get_c1px32_k$(i_0);
              var author = _destruct__k2r9zo.component1_7eebsc_k$();
              var answerer = _destruct__k2r9zo.component2_7eebsb_k$();
              var tmp$ret$11 = new RawAssignment('pkg_' + author + '_' + answerer + '_' + i_0, author, answerer, recipients.get_c1px32_k$(i_0));
              destination_0.add_utx5q5_k$(tmp$ret$11);
            }
             while (!(item_0 === last_1));
          var assignments = destination_0;
          if (this.validateAllInvariants_3n1axl_k$(playerIds, assignments)) {
            return assignments;
          }
        }
      }
       while (!(attempt === last));
    return null;
  }
  validateAllInvariants_3n1axl_k$(players, assignments) {
    var playerSet = toSet_0(players);
    var n = players.get_size_woubt6_k$();
    if (!(assignments.get_size_woubt6_k$() === n))
      return false;
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(assignments, 10));
    var _iterator__ex2g4s = assignments.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var item = _iterator__ex2g4s.next_20eer_k$();
      var tmp$ret$2 = item.authorId_1;
      destination.add_utx5q5_k$(tmp$ret$2);
    }
    var authors = destination;
    if (!equals(toSet_0(authors), playerSet) || !(authors.get_size_woubt6_k$() === n))
      return false;
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(assignments, 10));
    var _iterator__ex2g4s_0 = assignments.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
      var item_0 = _iterator__ex2g4s_0.next_20eer_k$();
      var tmp$ret$5 = item_0.answererId_1;
      destination_0.add_utx5q5_k$(tmp$ret$5);
    }
    var answerers = destination_0;
    if (!equals(toSet_0(answerers), playerSet) || !(answerers.get_size_woubt6_k$() === n))
      return false;
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination_1 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(assignments, 10));
    var _iterator__ex2g4s_1 = assignments.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
      var item_1 = _iterator__ex2g4s_1.next_20eer_k$();
      var tmp$ret$8 = item_1.recipientId_1;
      destination_1.add_utx5q5_k$(tmp$ret$8);
    }
    var recipients = destination_1;
    if (!equals(toSet_0(recipients), playerSet) || !(recipients.get_size_woubt6_k$() === n))
      return false;
    var _iterator__ex2g4s_2 = assignments.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
      var pkg = _iterator__ex2g4s_2.next_20eer_k$();
      if (pkg.authorId_1 === pkg.answererId_1)
        return false;
      if (pkg.recipientId_1 === pkg.authorId_1)
        return false;
      if (pkg.recipientId_1 === pkg.answererId_1)
        return false;
    }
    return true;
  }
}
class MysteryValidator$CorrectAnswersForPlayer {
  constructor(q1AnswererOfMyQuestions, q2AuthorOfQuestionsIAnswered, q3AuthorOfPackageIHeld, q4AnswererOfPackageIHeld) {
    this.q1AnswererOfMyQuestions_1 = q1AnswererOfMyQuestions;
    this.q2AuthorOfQuestionsIAnswered_1 = q2AuthorOfQuestionsIAnswered;
    this.q3AuthorOfPackageIHeld_1 = q3AuthorOfPackageIHeld;
    this.q4AnswererOfPackageIHeld_1 = q4AnswererOfPackageIHeld;
  }
  toString() {
    return 'CorrectAnswersForPlayer(' + 'q1AnswererOfMyQuestions=' + this.q1AnswererOfMyQuestions_1 + ', ' + 'q2AuthorOfQuestionsIAnswered=' + this.q2AuthorOfQuestionsIAnswered_1 + ', ' + 'q3AuthorOfPackageIHeld=' + this.q3AuthorOfPackageIHeld_1 + ', ' + 'q4AnswererOfPackageIHeld=' + this.q4AnswererOfPackageIHeld_1 + ')';
  }
  hashCode() {
    var result = getStringHashCode(this.q1AnswererOfMyQuestions_1);
    result = imul_0(result, 31) + getStringHashCode(this.q2AuthorOfQuestionsIAnswered_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.q3AuthorOfPackageIHeld_1) | 0;
    result = imul_0(result, 31) + getStringHashCode(this.q4AnswererOfPackageIHeld_1) | 0;
    return result;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof MysteryValidator$CorrectAnswersForPlayer))
      return false;
    if (!(this.q1AnswererOfMyQuestions_1 === other.q1AnswererOfMyQuestions_1))
      return false;
    if (!(this.q2AuthorOfQuestionsIAnswered_1 === other.q2AuthorOfQuestionsIAnswered_1))
      return false;
    if (!(this.q3AuthorOfPackageIHeld_1 === other.q3AuthorOfPackageIHeld_1))
      return false;
    if (!(this.q4AnswererOfPackageIHeld_1 === other.q4AnswererOfPackageIHeld_1))
      return false;
    return true;
  }
}
class MysteryValidator {
  deriveCorrectAnswers_cvznnn_k$(playerId, allPackages) {
    var tmp$ret$0;
    $l$block: {
      // Inline function 'kotlin.collections.first' call
      var _iterator__ex2g4s = allPackages.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        if (element.authorId_1 === playerId) {
          tmp$ret$0 = element;
          break $l$block;
        }
      }
      throw NoSuchElementException.new_kotlin_NoSuchElementException_eborbh_k$('Collection contains no element matching the predicate.');
    }
    var packageIAuthored = tmp$ret$0;
    var tmp$ret$2;
    $l$block_0: {
      // Inline function 'kotlin.collections.first' call
      var _iterator__ex2g4s_0 = allPackages.iterator_jk1svi_k$();
      while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
        var element_0 = _iterator__ex2g4s_0.next_20eer_k$();
        if (element_0.answererId_1 === playerId) {
          tmp$ret$2 = element_0;
          break $l$block_0;
        }
      }
      throw NoSuchElementException.new_kotlin_NoSuchElementException_eborbh_k$('Collection contains no element matching the predicate.');
    }
    var packageIAnswered = tmp$ret$2;
    // Inline function 'kotlin.collections.filter' call
    // Inline function 'kotlin.collections.filterTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    var _iterator__ex2g4s_1 = allPackages.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
      var element_1 = _iterator__ex2g4s_1.next_20eer_k$();
      if (element_1.recipientIds_1.contains_aljjnj_k$(playerId)) {
        destination.add_utx5q5_k$(element_1);
      }
    }
    var packagesIReceived = destination;
    // Inline function 'kotlin.require' call
    if (!(packagesIReceived.get_size_woubt6_k$() === 1)) {
      var message = 'Player ' + playerId + ' must have received exactly 1 package, but found ' + packagesIReceived.get_size_woubt6_k$();
      throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
    }
    var myHeldPackage = first(packagesIReceived);
    return new MysteryValidator$CorrectAnswersForPlayer(packageIAuthored.answererId_1, packageIAnswered.authorId_1, myHeldPackage.authorId_1, myHeldPackage.answererId_1);
  }
  evaluateGuess_rx1sji_k$(currentProgress, challengeType, singleSuspectId, suspectPair, correctAnswers) {
    if (currentProgress.isEliminated_1) {
      return GuessValidationResult$PlayerEliminated$getInstance();
    }
    if (currentProgress.solvedChallenges_1.contains_aljjnj_k$(challengeType)) {
      return new GuessValidationResult$AlreadySolved(challengeType);
    }
    var tmp;
    if (singleSuspectId == null) {
      tmp = suspectPair == null ? null : firstOrNull(suspectPair);
    } else {
      tmp = singleSuspectId;
    }
    var effectiveSuspectId = tmp;
    switch (challengeType.ordinal_1) {
      case 0:
        // Inline function 'kotlin.text.isNullOrBlank' call

        if (effectiveSuspectId == null || isBlank(effectiveSuspectId)) {
          return new GuessValidationResult$InvalidSubmission('Single suspect required for Q1');
        }

        var tmp_0 = effectiveSuspectId === correctAnswers.q1AnswererOfMyQuestions_1;
        break;
      case 1:
        // Inline function 'kotlin.text.isNullOrBlank' call

        if (effectiveSuspectId == null || isBlank(effectiveSuspectId)) {
          return new GuessValidationResult$InvalidSubmission('Single suspect required for Q2');
        }

        tmp_0 = effectiveSuspectId === correctAnswers.q2AuthorOfQuestionsIAnswered_1;
        break;
      case 2:
        // Inline function 'kotlin.text.isNullOrBlank' call

        if (effectiveSuspectId == null || isBlank(effectiveSuspectId)) {
          return new GuessValidationResult$InvalidSubmission('Single suspect required for Q3');
        }

        tmp_0 = effectiveSuspectId === correctAnswers.q3AuthorOfPackageIHeld_1;
        break;
      case 3:
        // Inline function 'kotlin.text.isNullOrBlank' call

        if (effectiveSuspectId == null || isBlank(effectiveSuspectId)) {
          return new GuessValidationResult$InvalidSubmission('Single suspect required for Q4');
        }

        tmp_0 = effectiveSuspectId === correctAnswers.q4AnswererOfPackageIHeld_1;
        break;
      default:
        throwNoWhenBranchMatchedException(challengeType);
        break;
    }
    var isCorrect = tmp_0;
    var tmp_1;
    if (isCorrect) {
      tmp_1 = new GuessValidationResult$Correct(challengeType);
    } else {
      var newMistakes = currentProgress.ordinaryMistakesUsed_1 + 1 | 0;
      var eliminated = newMistakes > currentProgress.get_totalMistakeAllowance_mipaxh_k$();
      tmp_1 = new GuessValidationResult$Incorrect(challengeType, newMistakes, eliminated);
    }
    return tmp_1;
  }
}
class RuleSetVersion extends Enum {}
class ValidationRules$QuestionValidationResult {}
class ValidationRules$QuestionValidationResult$Valid extends ValidationRules$QuestionValidationResult {
  constructor() {
    ValidationRules$QuestionValidationResult$Valid$instance = null;
    super();
    ValidationRules$QuestionValidationResult$Valid$instance = this;
  }
  toString() {
    return 'Valid';
  }
  hashCode() {
    return -47590628;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ValidationRules$QuestionValidationResult$Valid))
      return false;
    return true;
  }
}
class ValidationRules$QuestionValidationResult$Error extends ValidationRules$QuestionValidationResult {
  constructor(message) {
    super();
    this.message_1 = message;
  }
  toString() {
    return 'Error(' + 'message=' + this.message_1 + ')';
  }
  hashCode() {
    return getStringHashCode(this.message_1);
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ValidationRules$QuestionValidationResult$Error))
      return false;
    if (!(this.message_1 === other.message_1))
      return false;
    return true;
  }
}
class ValidationRules$AnswerValidationResult {}
class ValidationRules$AnswerValidationResult$Valid extends ValidationRules$AnswerValidationResult {
  constructor() {
    ValidationRules$AnswerValidationResult$Valid$instance = null;
    super();
    ValidationRules$AnswerValidationResult$Valid$instance = this;
  }
  toString() {
    return 'Valid';
  }
  hashCode() {
    return 337619316;
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ValidationRules$AnswerValidationResult$Valid))
      return false;
    return true;
  }
}
class ValidationRules$AnswerValidationResult$Error extends ValidationRules$AnswerValidationResult {
  constructor(message) {
    super();
    this.message_1 = message;
  }
  toString() {
    return 'Error(' + 'message=' + this.message_1 + ')';
  }
  hashCode() {
    return getStringHashCode(this.message_1);
  }
  equals(other) {
    if (this === other)
      return true;
    if (!(other instanceof ValidationRules$AnswerValidationResult$Error))
      return false;
    if (!(this.message_1 === other.message_1))
      return false;
    return true;
  }
}
class ValidationRules {
  constructor() {
    this.MIN_PLAYERS_1 = 4;
    this.MAX_PLAYERS_1 = 20;
    this.QUESTIONS_PER_PACKAGE_1 = 3;
    this.ANSWERS_PER_PACKAGE_1 = 3;
    this.PACKAGES_RECEIVED_PER_PLAYER_1 = 1;
    this.FREE_ALLOWANCE_1 = 1;
    this.JOKER_REWARD_1 = 1;
    this.MIN_QUESTION_LENGTH_1 = 5;
    this.MAX_QUESTION_LENGTH_1 = 300;
    this.MAX_ANSWER_LENGTH_1 = 500;
  }
  calculateBaseAllowedWrongGuesses_41ywyi_k$(playerCount, version) {
    switch (version.ordinal_1) {
      case 0:
        var tmp = 2;
        break;
      case 1:
        tmp = (playerCount + 3 | 0) / 4 | 0;
        break;
      default:
        throwNoWhenBranchMatchedException(version);
        break;
    }
    return tmp;
  }
  calculateInitialAllowance_wj300n_k$(playerCount, version) {
    return this.calculateBaseAllowedWrongGuesses_41ywyi_k$(playerCount, version) + 1 | 0;
  }
  calculateInitialAllowance$default_1mshjg_k$(playerCount, version, $super) {
    version = version === VOID ? RuleSetVersion$V2_PROPORTIONAL$getInstance() : version;
    return $super === VOID ? this.calculateInitialAllowance_wj300n_k$(playerCount, version) : $super.calculateInitialAllowance_wj300n_k$.call(this, playerCount, version);
  }
  calculateMaximumAllowance_u1isfv_k$(playerCount, version) {
    return this.calculateInitialAllowance_wj300n_k$(playerCount, version) + 1 | 0;
  }
  calculateMaximumAllowance$default_xb7m7c_k$(playerCount, version, $super) {
    version = version === VOID ? RuleSetVersion$V2_PROPORTIONAL$getInstance() : version;
    return $super === VOID ? this.calculateMaximumAllowance_u1isfv_k$(playerCount, version) : $super.calculateMaximumAllowance_u1isfv_k$.call(this, playerCount, version);
  }
  calculateJokerTarget_j62b22_k$(playerCount) {
    return (imul_0(2, playerCount) + 2 | 0) / 3 | 0;
  }
  calculateCollectiveWaveSize_hvncly_k$(playerCount) {
    return (playerCount + 1 | 0) / 2 | 0;
  }
  validateQuestions_s082zv_k$(questions) {
    if (!(questions.get_size_woubt6_k$() === 3)) {
      return new ValidationRules$QuestionValidationResult$Error('Exactly ' + 3 + ' questions are required, got ' + questions.get_size_woubt6_k$() + '.');
    }
    var iterator = questions.iterator_jk1svi_k$();
    var index = 0;
    while (iterator.hasNext_bitz1p_k$()) {
      var idx = index;
      index = index + 1 | 0;
      var q = iterator.next_20eer_k$();
      // Inline function 'kotlin.text.trim' call
      var trimmed = toString_1(trim(isCharSequence(q) ? q : THROW_CCE()));
      if (trimmed.length < 5) {
        return new ValidationRules$QuestionValidationResult$Error('Question ' + (idx + 1 | 0) + ' is too short (minimum ' + 5 + ' characters).');
      }
      if (trimmed.length > 300) {
        return new ValidationRules$QuestionValidationResult$Error('Question ' + (idx + 1 | 0) + ' exceeds maximum of ' + 300 + ' characters.');
      }
    }
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(questions, 10));
    var _iterator__ex2g4s = questions.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var item = _iterator__ex2g4s.next_20eer_k$();
      // Inline function 'kotlin.text.trim' call
      // Inline function 'kotlin.text.lowercase' call
      // Inline function 'kotlin.js.asDynamic' call
      var tmp$ret$3 = toString_1(trim(isCharSequence(item) ? item : THROW_CCE())).toLowerCase();
      destination.add_utx5q5_k$(tmp$ret$3);
    }
    var uniqueCount = distinct(destination).get_size_woubt6_k$();
    if (!(uniqueCount === 3)) {
      return new ValidationRules$QuestionValidationResult$Error('Duplicate questions from the same author are forbidden.');
    }
    return ValidationRules$QuestionValidationResult$Valid$getInstance();
  }
  validateAnswers_a1jedn_k$(answers, expectedQuestionIds) {
    if (!(answers.get_size_woubt6_k$() === expectedQuestionIds.get_size_woubt6_k$())) {
      return new ValidationRules$AnswerValidationResult$Error('All ' + expectedQuestionIds.get_size_woubt6_k$() + ' questions must be answered.');
    }
    var _iterator__ex2g4s = expectedQuestionIds.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var qId = _iterator__ex2g4s.next_20eer_k$();
      var tmp0_safe_receiver = answers.get_wei43m_k$(qId);
      var tmp;
      if (tmp0_safe_receiver == null) {
        tmp = null;
      } else {
        // Inline function 'kotlin.text.trim' call
        tmp = toString_1(trim(isCharSequence(tmp0_safe_receiver) ? tmp0_safe_receiver : THROW_CCE()));
      }
      var ans = tmp;
      // Inline function 'kotlin.text.isNullOrEmpty' call
      if (ans == null || charSequenceLength(ans) === 0) {
        return new ValidationRules$AnswerValidationResult$Error('Missing answer for question ' + qId + '.');
      }
      if (ans.length > 500) {
        return new ValidationRules$AnswerValidationResult$Error('Answer exceeds maximum of 500 characters.');
      }
    }
    return ValidationRules$AnswerValidationResult$Valid$getInstance();
  }
  canStartGame_98k6vl_k$(playerCount, allReady) {
    if (playerCount < 4) {
      return to(false, 'At least 4 players required.');
    }
    if (playerCount > 20) {
      return to(false, 'Maximum 20 players allowed.');
    }
    if (!((playerCount % 2 | 0) === 0)) {
      return to(false, 'Player count must be an even number.');
    }
    if (!allReady) {
      return to(false, 'All players must mark themselves ready.');
    }
    return to(true, null);
  }
}
class DetectiveGameEngine {
  constructor(roomPin, hostPlayerId, ruleSetVersion, random, assignmentSolver, mysteryValidator, lock) {
    ruleSetVersion = ruleSetVersion === VOID ? RuleSetVersion$V1_CLASSIC$getInstance() : ruleSetVersion;
    random = random === VOID ? Random$Default$getInstance() : random;
    assignmentSolver = assignmentSolver === VOID ? new AssignmentSolver() : assignmentSolver;
    mysteryValidator = mysteryValidator === VOID ? new MysteryValidator() : mysteryValidator;
    this.roomPin_1 = roomPin;
    this.hostPlayerId_1 = hostPlayerId;
    this.ruleSetVersion_1 = ruleSetVersion;
    this.random_1 = random;
    this.assignmentSolver_1 = assignmentSolver;
    this.mysteryValidator_1 = mysteryValidator;
    this.lock_1 = lock;
    this.phase_1 = GamePhase$LOBBY$getInstance();
    this.originalPlayerCount_1 = 0;
    this.currentRound_1 = GameRound$ROUND_1$getInstance();
    this.roundState_1 = null;
    // Inline function 'kotlin.collections.mutableMapOf' call
    this._players_1 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$();
    // Inline function 'kotlin.collections.mutableListOf' call
    this._questions_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.mutableListOf' call
    this._answers_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.mutableListOf' call
    this._packages_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.mutableListOf' call
    this._publiclyRevealedPackages_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.mutableMapOf' call
    this._playerProgress_1 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$();
    // Inline function 'kotlin.collections.mutableMapOf' call
    this._assignedAnswererToAuthor_1 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$();
    this.winnerPlayerId_1 = null;
    this.jokerPlayerId_1 = null;
    this.jokerTarget_1 = 0;
    this.eligibleEliminationCount_1 = 0;
    this.jokerStatus_1 = JokerStatus$ACTIVE$getInstance();
    this.gameWinnerType_1 = GameWinnerType$NONE$getInstance();
    this.gameEndReason_1 = null;
    // Inline function 'kotlin.collections.mutableSetOf' call
    this._correctJokerIdentifiers_1 = LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$();
    this._jokerCompleteDatabase_1 = null;
    this._jokerLetter_1 = null;
    // Inline function 'kotlin.collections.mutableMapOf' call
    this._playerWillStatus_1 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$();
    // Inline function 'kotlin.collections.mutableListOf' call
    this._publishedWills_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.mutableSetOf' call
    this._penalisedJokerIdentifiers_1 = LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$();
    this._collectivePenaltyServed_1 = false;
    // Inline function 'kotlin.collections.mutableSetOf' call
    this._countedEliminations_1 = LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$();
    this.cachedRawAssignments_1 = null;
    this.roundStartMark_1 = null;
  }
  get_players_6wax4n_k$() {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        tmp$ret$0 = toMap(this._players_1);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  get_playerProgress_rcpa9j_k$() {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        tmp$ret$0 = toMap(this._playerProgress_1);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  get_collectiveEliminationThreshold_aopmgz_k$() {
    var count = this.originalPlayerCount_1 > 0 ? this.originalPlayerCount_1 : this._players_1.get_size_woubt6_k$();
    // Inline function 'kotlin.comparisons.maxOf' call
    var b = ValidationRules$instance.calculateCollectiveWaveSize_hvncly_k$(count);
    return Math.max(1, b);
  }
  assignJoker_m4tb17_k$(playerId, target) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        this.jokerPlayerId_1 = playerId;
        var count = this.originalPlayerCount_1 > 0 ? this.originalPlayerCount_1 : this._players_1.get_size_woubt6_k$();
        this.jokerTarget_1 = target == null ? ValidationRules$instance.calculateJokerTarget_j62b22_k$(count) : target;
        var tmp1_safe_receiver = this._players_1.get_wei43m_k$(playerId);
        if (tmp1_safe_receiver == null)
          null;
        else {
          // Inline function 'kotlin.let' call
          var tmp0_0 = this._players_1;
          // Inline function 'kotlin.collections.set' call
          var value = tmp1_safe_receiver.copy$default_uy5my4_k$(VOID, VOID, VOID, PlayerRole$JOKER$getInstance());
          tmp0_0.put_4fpzoq_k$(playerId, value);
        }
        var tmp2_safe_receiver = this._playerProgress_1.get_wei43m_k$(playerId);
        if (tmp2_safe_receiver == null)
          null;
        else {
          // Inline function 'kotlin.let' call
          var tmp0_1 = this._playerProgress_1;
          // Inline function 'kotlin.collections.set' call
          var value_0 = tmp2_safe_receiver.copy$default_p7nwvf_k$(VOID, PlayerRole$JOKER$getInstance());
          tmp0_1.put_4fpzoq_k$(playerId, value_0);
        }
        var tmp3_safe_receiver = this._players_1.get_wei43m_k$(playerId);
        var tmp4_elvis_lhs = tmp3_safe_receiver == null ? null : tmp3_safe_receiver.nickname_1;
        this._jokerLetter_1 = new JokerLetter(playerId, tmp4_elvis_lhs == null ? playerId : tmp4_elvis_lhs, this.roomPin_1, this.jokerTarget_1, Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$());
        tmp$ret$0 = Unit$instance;
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  assignJoker$default_83xlab_k$(playerId, target, $super) {
    target = target === VOID ? null : target;
    var tmp;
    if ($super === VOID) {
      this.assignJoker_m4tb17_k$(playerId, target);
      tmp = Unit$instance;
    } else {
      tmp = $super.assignJoker_m4tb17_k$.call(this, playerId, target);
    }
    return tmp;
  }
  joinPlayer_piu7pu_k$(player) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$LOBBY$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Cannot join game in phase ' + this.phase_1.toString());
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        if (this._players_1.get_size_woubt6_k$() >= 20) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Room is full (max 20)');
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        }
        var tmp0_0 = this._players_1;
        // Inline function 'kotlin.collections.set' call
        var key = player.id_1;
        tmp0_0.put_4fpzoq_k$(key, player);
        var tmp0_1 = this._playerProgress_1;
        var tmp2 = player.id_1;
        // Inline function 'kotlin.collections.set' call
        var value = new PlayerProgress(player.id_1, PlayerRole$DETECTIVE$getInstance());
        tmp0_1.put_4fpzoq_k$(tmp2, value);
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  setPlayerReady_dkx770_k$(playerId, isReady) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$LOBBY$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Cannot change ready status outside lobby');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var tmp0_elvis_lhs = this._players_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Player not found');
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var p = tmp;
        var tmp0_0 = this._players_1;
        // Inline function 'kotlin.collections.set' call
        var value = p.copy$default_uy5my4_k$(VOID, VOID, VOID, VOID, isReady);
        tmp0_0.put_4fpzoq_k$(playerId, value);
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  startGame_dmkti1_k$(requestingPlayerId) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block_1: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!(requestingPlayerId === this.hostPlayerId_1)) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Only the host can start the investigation');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        if (!this.phase_1.equals(GamePhase$LOBBY$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Game is already in progress');
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        }
        var tmp = this._players_1.get_size_woubt6_k$();
        var tmp0_0 = this._players_1.get_values_ksazhn_k$();
        var tmp$ret$4;
        $l$block_0: {
          // Inline function 'kotlin.collections.all' call
          var tmp_0;
          if (isInterface(tmp0_0, Collection)) {
            tmp_0 = tmp0_0.isEmpty_y1axqb_k$();
          } else {
            tmp_0 = false;
          }
          if (tmp_0) {
            tmp$ret$4 = true;
            break $l$block_0;
          }
          var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
          while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
            var element = _iterator__ex2g4s.next_20eer_k$();
            if (!element.isReady_1) {
              tmp$ret$4 = false;
              break $l$block_0;
            }
          }
          tmp$ret$4 = true;
        }
        var _destruct__k2r9zo = ValidationRules$instance.canStartGame_98k6vl_k$(tmp, tmp$ret$4);
        var canStart = _destruct__k2r9zo.component1_7eebsc_k$();
        var reason = _destruct__k2r9zo.component2_7eebsb_k$();
        if (!canStart) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_1 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$(reason == null ? 'Cannot start game' : reason);
          return Result$__init__impl__6qmjmw(createFailure(exception_1));
        }
        this.originalPlayerCount_1 = this._players_1.get_size_woubt6_k$();
        var initialAllowance = ValidationRules$instance.calculateInitialAllowance_wj300n_k$(this.originalPlayerCount_1, this.ruleSetVersion_1);
        // Inline function 'kotlin.collections.forEach' call
        var _iterator__ex2g4s_0 = this._players_1.get_keys_wop4xp_k$().iterator_jk1svi_k$();
        while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
          var element_0 = _iterator__ex2g4s_0.next_20eer_k$();
          var existing = this._playerProgress_1.get_wei43m_k$(element_0);
          if (!(existing == null)) {
            var tmp0_1 = this._playerProgress_1;
            // Inline function 'kotlin.collections.set' call
            var value = existing.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, VOID, initialAllowance, 0, 0, VOID, VOID, false);
            tmp0_1.put_4fpzoq_k$(element_0, value);
          }
        }
        var tmp_1;
        if (this.jokerPlayerId_1 == null) {
          // Inline function 'kotlin.collections.isNotEmpty' call
          tmp_1 = !this._players_1.isEmpty_y1axqb_k$();
        } else {
          tmp_1 = false;
        }
        if (tmp_1) {
          var playerIds = toList_0(this._players_1.get_keys_wop4xp_k$());
          var chosenJoker = random(playerIds, this.random_1);
          this.assignJoker$default_83xlab_k$(chosenJoker);
        }
        this.phase_1 = GamePhase$QUESTION_CREATION$getInstance();
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block_1;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  submitQuestions_ef4l50_k$(playerId, questionTexts) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block_1: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$QUESTION_CREATION$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Not in question creation phase');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var tmp0_elvis_lhs = this._players_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Player not found');
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var p = tmp;
        var validation = ValidationRules$instance.validateQuestions_s082zv_k$(questionTexts);
        if (validation instanceof ValidationRules$QuestionValidationResult$Error) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_1 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(validation.message_1);
          return Result$__init__impl__6qmjmw(createFailure(exception_1));
        }
        var tmp0_0 = this._questions_1;
        var tmp$ret$5;
        $l$block_0: {
          // Inline function 'kotlin.collections.any' call
          var tmp_0;
          if (isInterface(tmp0_0, Collection)) {
            tmp_0 = tmp0_0.isEmpty_y1axqb_k$();
          } else {
            tmp_0 = false;
          }
          if (tmp_0) {
            tmp$ret$5 = false;
            break $l$block_0;
          }
          var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
          while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
            var element = _iterator__ex2g4s.next_20eer_k$();
            if (element.authorId_1 === playerId) {
              tmp$ret$5 = true;
              break $l$block_0;
            }
          }
          tmp$ret$5 = false;
        }
        if (tmp$ret$5) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_2 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Questions already submitted for this author');
          return Result$__init__impl__6qmjmw(createFailure(exception_2));
        }
        // Inline function 'kotlin.collections.forEachIndexed' call
        var index = 0;
        var _iterator__ex2g4s_0 = questionTexts.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
          var item = _iterator__ex2g4s_0.next_20eer_k$();
          var _unary__edvuaz = index;
          index = _unary__edvuaz + 1 | 0;
          var tmp_1 = 'q_' + playerId + '_' + checkIndexOverflow(_unary__edvuaz);
          // Inline function 'kotlin.text.trim' call
          var tmp$ret$10 = toString_1(trim(isCharSequence(item) ? item : THROW_CCE()));
          this._questions_1.add_utx5q5_k$(new Question(tmp_1, playerId, tmp$ret$10));
        }
        // Inline function 'kotlin.collections.map' call
        var this_0 = this._questions_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
        var _iterator__ex2g4s_1 = this_0.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
          var item_0 = _iterator__ex2g4s_1.next_20eer_k$();
          var tmp$ret$13 = item_0.authorId_1;
          destination.add_utx5q5_k$(tmp$ret$13);
        }
        var authorsCount = distinct(destination).get_size_woubt6_k$();
        if (authorsCount === this._players_1.get_size_woubt6_k$()) {
          DetectiveGameEngine$setupAnsweringPhase(this);
        }
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block_1;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  submitAnswers_uijtlc_k$(playerId, answersMap) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block_1: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$ANSWERING$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Not in answering phase');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var tmp0_elvis_lhs = this._assignedAnswererToAuthor_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('No questions assigned to player ' + playerId);
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var authorIdWhoseQuestionsIAnswer = tmp;
        // Inline function 'kotlin.collections.filter' call
        var tmp0_0 = this._questions_1;
        // Inline function 'kotlin.collections.filterTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
        while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
          var element = _iterator__ex2g4s.next_20eer_k$();
          if (element.authorId_1 === authorIdWhoseQuestionsIAnswer) {
            destination.add_utx5q5_k$(element);
          }
        }
        var expectedQuestions = destination;
        // Inline function 'kotlin.collections.map' call
        // Inline function 'kotlin.collections.mapTo' call
        var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(expectedQuestions, 10));
        var _iterator__ex2g4s_0 = expectedQuestions.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
          var item = _iterator__ex2g4s_0.next_20eer_k$();
          var tmp$ret$9 = item.id_1;
          destination_0.add_utx5q5_k$(tmp$ret$9);
        }
        var expectedQIds = destination_0;
        var validation = ValidationRules$instance.validateAnswers_a1jedn_k$(answersMap, expectedQIds);
        if (validation instanceof ValidationRules$AnswerValidationResult$Error) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_1 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(validation.message_1);
          return Result$__init__impl__6qmjmw(createFailure(exception_1));
        }
        var tmp0_1 = this._answers_1;
        var tmp$ret$11;
        $l$block_0: {
          // Inline function 'kotlin.collections.any' call
          var tmp_0;
          if (isInterface(tmp0_1, Collection)) {
            tmp_0 = tmp0_1.isEmpty_y1axqb_k$();
          } else {
            tmp_0 = false;
          }
          if (tmp_0) {
            tmp$ret$11 = false;
            break $l$block_0;
          }
          var _iterator__ex2g4s_1 = tmp0_1.iterator_jk1svi_k$();
          while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
            var element_0 = _iterator__ex2g4s_1.next_20eer_k$();
            if (element_0.answererId_1 === playerId) {
              tmp$ret$11 = true;
              break $l$block_0;
            }
          }
          tmp$ret$11 = false;
        }
        if (tmp$ret$11) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_2 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Answers already submitted for this player');
          return Result$__init__impl__6qmjmw(createFailure(exception_2));
        }
        // Inline function 'kotlin.collections.forEachIndexed' call
        var index = 0;
        var _iterator__ex2g4s_2 = expectedQIds.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
          var item_0 = _iterator__ex2g4s_2.next_20eer_k$();
          var _unary__edvuaz = index;
          index = _unary__edvuaz + 1 | 0;
          var tmp_1 = 'ans_' + playerId + '_' + checkIndexOverflow(_unary__edvuaz);
          // Inline function 'kotlin.text.trim' call
          var this_0 = ensureNotNull(answersMap.get_wei43m_k$(item_0));
          var tmp$ret$16 = toString_1(trim(isCharSequence(this_0) ? this_0 : THROW_CCE()));
          this._answers_1.add_utx5q5_k$(new Answer(tmp_1, item_0, playerId, tmp$ret$16));
        }
        // Inline function 'kotlin.collections.map' call
        var this_1 = this._answers_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination_1 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_1, 10));
        var _iterator__ex2g4s_3 = this_1.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
          var item_1 = _iterator__ex2g4s_3.next_20eer_k$();
          var tmp$ret$19 = item_1.answererId_1;
          destination_1.add_utx5q5_k$(tmp$ret$19);
        }
        var answerersCount = distinct(destination_1).get_size_woubt6_k$();
        if (answerersCount === this._players_1.get_size_woubt6_k$()) {
          DetectiveGameEngine$assembleAndDistributePackages(this);
        }
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block_1;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  isRoundTimedOut_5w0kjr_k$(currentEpochMillis) {
    var tmp0 = this.lock_1;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        var tmp0_elvis_lhs = this.roundState_1;
        var tmp;
        if (tmp0_elvis_lhs == null) {
          return false;
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var rs = tmp;
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance()) || rs.isResolved_1)
          return false;
        var tmp1_safe_receiver = this.roundStartMark_1;
        var tmp2_safe_receiver = tmp1_safe_receiver == null ? null : tmp1_safe_receiver.elapsedNow_htaq0g_k$();
        var tmp_0;
        var tmp_1 = tmp2_safe_receiver;
        if ((tmp_1 == null ? null : new Duration(tmp_1)) == null) {
          tmp_0 = null;
        } else {
          tmp_0 = Duration$__get_inWholeMilliseconds__impl__2gww1a(tmp2_safe_receiver);
        }
        var tmp3_elvis_lhs = tmp_0;
        var monotonicElapsedMillis = tmp3_elvis_lhs == null ? subtract(currentEpochMillis, rs.startedAtEpochMillis_1) : tmp3_elvis_lhs;
        return monotonicElapsedMillis >= rs.durationMillis_1 || currentEpochMillis >= rs.deadlineEpochMillis_1;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
  }
  eliminateDetectiveAtomically_ls7yy3_k$(playerId, reason) {
    var tmp0 = this.lock_1;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance()) && !this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          return false;
        }
        if (playerId === this.jokerPlayerId_1) {
          return false;
        }
        var tmp0_elvis_lhs = this._playerProgress_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          return false;
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var progress = tmp;
        if (!progress.role_1.equals(PlayerRole$DETECTIVE$getInstance())) {
          return false;
        }
        if (progress.isEliminated_1) {
          return false;
        }
        var updatedProgress = progress.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, VOID, VOID, VOID, VOID, VOID, VOID, VOID, true, reason, true);
        // Inline function 'kotlin.collections.set' call
        this._playerProgress_1.put_4fpzoq_k$(playerId, updatedProgress);
        var tmp1_safe_receiver = this._players_1.get_wei43m_k$(playerId);
        if (tmp1_safe_receiver == null)
          null;
        else {
          // Inline function 'kotlin.let' call
          var tmp0_0 = this._players_1;
          // Inline function 'kotlin.collections.set' call
          var value = tmp1_safe_receiver.copy$default_uy5my4_k$(VOID, VOID, VOID, VOID, VOID, VOID, true);
          tmp0_0.put_4fpzoq_k$(playerId, value);
        }
        DetectiveGameEngine$revealHeldPackageForEliminatedDetective(this, playerId);
        if (this._countedEliminations_1.add_utx5q5_k$(playerId)) {
          this.eligibleEliminationCount_1 = this.eligibleEliminationCount_1 + 1 | 0;
        }
        if (this.eligibleEliminationCount_1 >= this.jokerTarget_1 && this.gameWinnerType_1.equals(GameWinnerType$NONE$getInstance()) && this.jokerStatus_1.equals(JokerStatus$ACTIVE$getInstance())) {
          this.winnerPlayerId_1 = this.jokerPlayerId_1;
          this.gameWinnerType_1 = GameWinnerType$JOKER$getInstance();
          this.jokerStatus_1 = JokerStatus$WON$getInstance();
          this.phase_1 = GamePhase$FINISHED$getInstance();
          this.gameEndReason_1 = 'Joker reached elimination target (' + this.eligibleEliminationCount_1 + ' / ' + this.jokerTarget_1 + ')';
        }
        if (!this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          var tmp0_1 = this._playerWillStatus_1;
          // Inline function 'kotlin.collections.set' call
          var value_0 = WillStatus$PENDING$getInstance();
          tmp0_1.put_4fpzoq_k$(playerId, value_0);
        } else {
          var tmp0_2 = this._playerWillStatus_1;
          // Inline function 'kotlin.collections.set' call
          var value_1 = WillStatus$UNAVAILABLE$getInstance();
          tmp0_2.put_4fpzoq_k$(playerId, value_1);
        }
        // Inline function 'kotlin.collections.filter' call
        var tmp0_3 = this._playerProgress_1.get_values_ksazhn_k$();
        // Inline function 'kotlin.collections.filterTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var _iterator__ex2g4s = tmp0_3.iterator_jk1svi_k$();
        while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
          var element = _iterator__ex2g4s.next_20eer_k$();
          if (element.role_1.equals(PlayerRole$DETECTIVE$getInstance()) && !element.isEliminated_1) {
            destination.add_utx5q5_k$(element);
          }
        }
        var activeDetectives = destination;
        if (activeDetectives.isEmpty_y1axqb_k$() && !this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          this.winnerPlayerId_1 = this.jokerPlayerId_1;
          this.gameWinnerType_1 = GameWinnerType$JOKER$getInstance();
          this.jokerStatus_1 = JokerStatus$WON$getInstance();
          this.phase_1 = GamePhase$FINISHED$getInstance();
          this.gameEndReason_1 = 'All detectives eliminated';
        }
        return true;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
  }
  submitGuess_syc9w_k$(playerId, challengeType, singleSuspectId, suspectPair) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance())) {
          return new GuessValidationResult$InvalidSubmission('Investigation is not currently active');
        }
        if (playerId === this.jokerPlayerId_1) {
          return new GuessValidationResult$InvalidSubmission('The Joker does not solve mystery challenges');
        }
        var tmp0_elvis_lhs = this._playerProgress_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          return new GuessValidationResult$InvalidSubmission('Player not found');
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var currentProgress = tmp;
        if (currentProgress.isEliminated_1) {
          return GuessValidationResult$PlayerEliminated$getInstance();
        }
        if (currentProgress.solvedChallenges_1.contains_aljjnj_k$(challengeType)) {
          return new GuessValidationResult$AlreadySolved(challengeType);
        }
        var correctAnswers = this.mysteryValidator_1.deriveCorrectAnswers_cvznnn_k$(playerId, this._packages_1);
        var result = this.mysteryValidator_1.evaluateGuess_rx1sji_k$(currentProgress, challengeType, singleSuspectId, suspectPair, correctAnswers);
        if (result instanceof GuessValidationResult$Correct) {
          var updatedSolved = plus(currentProgress.solvedChallenges_1, challengeType);
          var tmp_0;
          if (singleSuspectId == null) {
            tmp_0 = suspectPair == null ? null : firstOrNull(suspectPair);
          } else {
            tmp_0 = singleSuspectId;
          }
          var named = tmp_0;
          var tmp_1;
          if (named == null) {
            tmp_1 = null;
          } else {
            // Inline function 'kotlin.let' call
            var tmp0_safe_receiver = this._players_1.get_wei43m_k$(named);
            tmp_1 = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.nickname_1;
          }
          var namedNickname = tmp_1;
          var tmp_2;
          if (namedNickname == null) {
            tmp_2 = currentProgress.solvedSuspects_1;
          } else {
            tmp_2 = plus_1(currentProgress.solvedSuspects_1, to(challengeType, namedNickname));
          }
          var updatedProgress = currentProgress.copy$default_p7nwvf_k$(VOID, VOID, updatedSolved, tmp_2);
          // Inline function 'kotlin.collections.set' call
          this._playerProgress_1.put_4fpzoq_k$(playerId, updatedProgress);
          if (updatedProgress.get_isComplete_rto93g_k$() && this.winnerPlayerId_1 == null) {
            this.winnerPlayerId_1 = playerId;
            this.gameWinnerType_1 = GameWinnerType$REGULAR$getInstance();
            this.gameEndReason_1 = 'Player ' + playerId + ' solved all 4 mystery challenges';
            this.jokerStatus_1 = JokerStatus$LOST$getInstance();
            this.phase_1 = GamePhase$FINISHED$getInstance();
          } else {
            this.checkEarlyRoundAdvancement_bftrn7_k$();
          }
        } else {
          if (result instanceof GuessValidationResult$Incorrect) {
            var updatedProgress_0 = currentProgress.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, result.currentMistakes_1);
            // Inline function 'kotlin.collections.set' call
            this._playerProgress_1.put_4fpzoq_k$(playerId, updatedProgress_0);
            if (result.isEliminated_1) {
              this.eliminateDetectiveAtomically_ls7yy3_k$(playerId, EliminationReason$ORDINARY_MISTAKES$getInstance());
            }
          }
        }
        tmp$ret$0 = result;
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  submitJokerIdentification_6tqq5z_k$(playerId, accusedPlayerId) {
    var tmp0 = this.lock_1;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance())) {
          return new JokerIdentificationResult$InvalidSubmission('Investigation is not currently active');
        }
        if (playerId === this.jokerPlayerId_1) {
          return new JokerIdentificationResult$InvalidSubmission('The Joker cannot participate in Joker identification');
        }
        var tmp0_elvis_lhs = this._playerProgress_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          return new JokerIdentificationResult$InvalidSubmission('Player not found');
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var detective = tmp;
        if (detective.isEliminated_1) {
          return new JokerIdentificationResult$InvalidSubmission('Eliminated detectives cannot accuse the Joker');
        }
        if (detective.hasCorrectlyIdentifiedJoker_1) {
          return new JokerIdentificationResult$InvalidSubmission('You have already correctly identified the Joker');
        }
        if (accusedPlayerId === playerId) {
          return new JokerIdentificationResult$InvalidSubmission('You cannot accuse yourself of being the Joker');
        }
        if (!this._players_1.containsKey_aw81wo_k$(accusedPlayerId)) {
          return new JokerIdentificationResult$InvalidSubmission('Suspect player not found in this match');
        }
        if (accusedPlayerId === this.jokerPlayerId_1) {
          this._correctJokerIdentifiers_1.add_utx5q5_k$(playerId);
          var bonusMistakes = detective.jokerRewardGranted_1 ? 0 : 1;
          var tmp1_bonusMistakeAllowance = detective.bonusMistakeAllowance_1 + bonusMistakes | 0;
          var updated = detective.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, VOID, VOID, tmp1_bonusMistakeAllowance, VOID, VOID, true, true);
          // Inline function 'kotlin.collections.set' call
          this._playerProgress_1.put_4fpzoq_k$(playerId, updated);
          if (!this._collectivePenaltyServed_1) {
            // Inline function 'kotlin.collections.filter' call
            var tmp0_0 = this._correctJokerIdentifiers_1;
            // Inline function 'kotlin.collections.filterTo' call
            var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
            while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
              var element = _iterator__ex2g4s.next_20eer_k$();
              var tmp0_safe_receiver = this._playerProgress_1.get_wei43m_k$(element);
              if ((tmp0_safe_receiver == null ? null : tmp0_safe_receiver.isEliminated_1) === false) {
                destination.add_utx5q5_k$(element);
              }
            }
            var wave = destination;
            if (wave.get_size_woubt6_k$() >= this.get_collectiveEliminationThreshold_aopmgz_k$()) {
              this._collectivePenaltyServed_1 = true;
              this._penalisedJokerIdentifiers_1.addAll_4lah1e_k$(wave);
              var _iterator__ex2g4s_0 = wave.iterator_jk1svi_k$();
              while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
                var id = _iterator__ex2g4s_0.next_20eer_k$();
                this.eliminateDetectiveAtomically_ls7yy3_k$(id, EliminationReason$COLLECTIVE_JOKER_IDENTIFICATION_PENALTY$getInstance());
              }
            }
          }
          return new JokerIdentificationResult$Correct(bonusMistakes);
        } else {
          var newFailures = detective.jokerIdentificationFailures_1 + 1 | 0;
          if (newFailures === 1) {
            var forfeited = detective.bonusMistakeAllowance_1 - detective.forfeitedAllowance_1 | 0;
            // Inline function 'kotlin.comparisons.maxOf' call
            var tmp$ret$6 = Math.max(0, forfeited);
            var tmp2_forfeitedAllowance = detective.forfeitedAllowance_1 + tmp$ret$6 | 0;
            var updated_0 = detective.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, VOID, VOID, VOID, tmp2_forfeitedAllowance, 1);
            // Inline function 'kotlin.collections.set' call
            this._playerProgress_1.put_4fpzoq_k$(playerId, updated_0);
            return new JokerIdentificationResult$IncorrectFirst(forfeited);
          } else {
            var tmp0_1 = detective.forfeitedAllowance_1;
            // Inline function 'kotlin.comparisons.maxOf' call
            var b = detective.bonusMistakeAllowance_1;
            var tmp3_forfeitedAllowance = Math.max(tmp0_1, b);
            var updated_1 = detective.copy$default_p7nwvf_k$(VOID, VOID, VOID, VOID, VOID, VOID, VOID, tmp3_forfeitedAllowance, newFailures);
            // Inline function 'kotlin.collections.set' call
            this._playerProgress_1.put_4fpzoq_k$(playerId, updated_1);
            this.eliminateDetectiveAtomically_ls7yy3_k$(playerId, EliminationReason$SECOND_WRONG_JOKER_IDENTIFICATION$getInstance());
            return JokerIdentificationResult$IncorrectSecondEliminated$getInstance();
          }
        }
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
  }
  checkEarlyRoundAdvancement_bftrn7_k$() {
    var tmp0 = this.lock_1;
    $l$block_1: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance()))
          return false;
        // Inline function 'kotlin.collections.filter' call
        var tmp0_0 = this._playerProgress_1.get_values_ksazhn_k$();
        // Inline function 'kotlin.collections.filterTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
        while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
          var element = _iterator__ex2g4s.next_20eer_k$();
          if (element.role_1.equals(PlayerRole$DETECTIVE$getInstance()) && !element.isEliminated_1) {
            destination.add_utx5q5_k$(element);
          }
        }
        var activeDetectives = destination;
        if (activeDetectives.isEmpty_y1axqb_k$())
          return false;
        var target = this.currentRound_1.get_cumulativeMysteryThreshold_nri2dk_k$();
        var tmp$ret$5;
        $l$block_0: {
          // Inline function 'kotlin.collections.all' call
          var tmp;
          if (isInterface(activeDetectives, Collection)) {
            tmp = activeDetectives.isEmpty_y1axqb_k$();
          } else {
            tmp = false;
          }
          if (tmp) {
            tmp$ret$5 = true;
            break $l$block_0;
          }
          var _iterator__ex2g4s_0 = activeDetectives.iterator_jk1svi_k$();
          while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
            var element_0 = _iterator__ex2g4s_0.next_20eer_k$();
            if (!(element_0.solvedChallenges_1.get_size_woubt6_k$() >= target)) {
              tmp$ret$5 = false;
              break $l$block_0;
            }
          }
          tmp$ret$5 = true;
        }
        var allMet = tmp$ret$5;
        if (allMet) {
          var nextRound = this.currentRound_1.next_20eer_k$();
          if (!(nextRound == null)) {
            DetectiveGameEngine$startRound(this, nextRound);
            return true;
          }
        }
        return false;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
  }
  evaluateRoundTimeout_nfdxmd_k$(targetRound) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (!this.phase_1.equals(GamePhase$INVESTIGATION$getInstance()))
          return emptyList();
        if (!(targetRound == null) && !equals(targetRound, this.currentRound_1)) {
          return emptyList();
        }
        var rs = this.roundState_1;
        if (!(rs == null) && rs.isResolved_1) {
          return emptyList();
        }
        this.roundState_1 = rs == null ? null : rs.copy$default_46043j_k$(VOID, VOID, VOID, VOID, VOID, VOID, true);
        // Inline function 'kotlin.collections.mutableListOf' call
        var eliminatedIds = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var target = this.currentRound_1.get_cumulativeMysteryThreshold_nri2dk_k$();
        var tmp1_subject = this.currentRound_1;
        switch (tmp1_subject.ordinal_1) {
          case 0:
            // Inline function 'kotlin.collections.filter' call

            var tmp0_0 = this._playerProgress_1.get_values_ksazhn_k$();
            // Inline function 'kotlin.collections.filterTo' call

            var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
            while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
              var element = _iterator__ex2g4s.next_20eer_k$();
              if (element.role_1.equals(PlayerRole$DETECTIVE$getInstance()) && !element.isEliminated_1 && element.solvedChallenges_1.get_size_woubt6_k$() < target) {
                destination.add_utx5q5_k$(element);
              }
            }

            // Inline function 'kotlin.collections.map' call

            // Inline function 'kotlin.collections.mapTo' call

            var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination, 10));
            var _iterator__ex2g4s_0 = destination.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
              var item = _iterator__ex2g4s_0.next_20eer_k$();
              var tmp$ret$8 = item.playerId_1;
              destination_0.add_utx5q5_k$(tmp$ret$8);
            }

            var toEliminate = destination_0;
            var _iterator__ex2g4s_1 = toEliminate.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
              var id = _iterator__ex2g4s_1.next_20eer_k$();
              if (this.eliminateDetectiveAtomically_ls7yy3_k$(id, EliminationReason$ROUND_1_QUALIFICATION_FAILED$getInstance())) {
                eliminatedIds.add_utx5q5_k$(id);
              }
            }

            if (!this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
              DetectiveGameEngine$startRound(this, GameRound$ROUND_2$getInstance());
            }

            break;
          case 1:
            // Inline function 'kotlin.collections.filter' call

            var tmp0_1 = this._playerProgress_1.get_values_ksazhn_k$();
            // Inline function 'kotlin.collections.filterTo' call

            var destination_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            var _iterator__ex2g4s_2 = tmp0_1.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
              var element_0 = _iterator__ex2g4s_2.next_20eer_k$();
              if (element_0.role_1.equals(PlayerRole$DETECTIVE$getInstance()) && !element_0.isEliminated_1 && element_0.solvedChallenges_1.get_size_woubt6_k$() < target) {
                destination_1.add_utx5q5_k$(element_0);
              }
            }

            // Inline function 'kotlin.collections.map' call

            // Inline function 'kotlin.collections.mapTo' call

            var destination_2 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination_1, 10));
            var _iterator__ex2g4s_3 = destination_1.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
              var item_0 = _iterator__ex2g4s_3.next_20eer_k$();
              var tmp$ret$14 = item_0.playerId_1;
              destination_2.add_utx5q5_k$(tmp$ret$14);
            }

            var toEliminate_0 = destination_2;
            var _iterator__ex2g4s_4 = toEliminate_0.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_4.hasNext_bitz1p_k$()) {
              var id_0 = _iterator__ex2g4s_4.next_20eer_k$();
              if (this.eliminateDetectiveAtomically_ls7yy3_k$(id_0, EliminationReason$ROUND_2_QUALIFICATION_FAILED$getInstance())) {
                eliminatedIds.add_utx5q5_k$(id_0);
              }
            }

            if (!this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
              DetectiveGameEngine$startRound(this, GameRound$ROUND_3$getInstance());
            }

            break;
          case 2:
            if (this.gameWinnerType_1.equals(GameWinnerType$NONE$getInstance()) && !this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
              this.winnerPlayerId_1 = this.jokerPlayerId_1;
              this.gameWinnerType_1 = GameWinnerType$JOKER$getInstance();
              this.jokerStatus_1 = JokerStatus$WON$getInstance();
              this.phase_1 = GamePhase$FINISHED$getInstance();
              this.gameEndReason_1 = 'Round 3 timeout without detective solving all 4 mysteries';
            }

            break;
          default:
            throwNoWhenBranchMatchedException(tmp1_subject);
            break;
        }
        tmp$ret$0 = eliminatedIds;
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  submitWill_avybj1_k$(playerId, willType, targetPlayerId, payloadText, isSelfInference) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Match has already ended; will submission rejected');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var status = this._playerWillStatus_1.get_wei43m_k$(playerId);
        if (!equals(status, WillStatus$PENDING$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Will submission is not pending for player ' + playerId);
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        }
        if (isBlank(payloadText)) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_1 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Will payload text cannot be blank');
          return Result$__init__impl__6qmjmw(createFailure(exception_1));
        }
        var tmp0_elvis_lhs = this._players_1.get_wei43m_k$(playerId);
        var tmp;
        if (tmp0_elvis_lhs == null) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_2 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Player not found');
          return Result$__init__impl__6qmjmw(createFailure(exception_2));
        } else {
          tmp = tmp0_elvis_lhs;
        }
        var player = tmp;
        var tmp_0;
        if (targetPlayerId == null) {
          tmp_0 = null;
        } else {
          // Inline function 'kotlin.let' call
          var tmp0_safe_receiver = this._players_1.get_wei43m_k$(targetPlayerId);
          tmp_0 = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.nickname_1;
        }
        var targetNickname = tmp_0;
        var tmp_1 = 'will_' + playerId + '_' + Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$().toString();
        // Inline function 'kotlin.text.trim' call
        var tmp$ret$8 = toString_1(trim(isCharSequence(payloadText) ? payloadText : THROW_CCE()));
        var record = new WillRecord(tmp_1, playerId, player.nickname_1, player.avatarId_1, willType, targetPlayerId, targetNickname, tmp$ret$8, VOID, isSelfInference, Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$());
        this._publishedWills_1.add_utx5q5_k$(record);
        var tmp0_0 = this._playerWillStatus_1;
        // Inline function 'kotlin.collections.set' call
        var value = WillStatus$SUBMITTED$getInstance();
        tmp0_0.put_4fpzoq_k$(playerId, value);
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(record);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  answerWillQuestion_s2mwth_k$(playerId, willId, answerText) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block_0: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        if (this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Match has already ended; will answer rejected');
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var tmp0_0 = this._publishedWills_1;
        var tmp$ret$3;
        $l$block: {
          // Inline function 'kotlin.collections.indexOfFirst' call
          var index = 0;
          var _iterator__ex2g4s = tmp0_0.iterator_jk1svi_k$();
          while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
            var item = _iterator__ex2g4s.next_20eer_k$();
            if (item.id_1 === willId) {
              tmp$ret$3 = index;
              break $l$block;
            }
            index = index + 1 | 0;
          }
          tmp$ret$3 = -1;
        }
        var idx = tmp$ret$3;
        if (idx === -1) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_0 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Will not found: ' + willId);
          return Result$__init__impl__6qmjmw(createFailure(exception_0));
        }
        var will = this._publishedWills_1.get_c1px32_k$(idx);
        if (!will.willType_1.equals(WillType$QUESTION$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_1 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Will is not a question');
          return Result$__init__impl__6qmjmw(createFailure(exception_1));
        }
        if (!(will.targetPlayerId_1 === playerId)) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_2 = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Only target player can answer this question');
          return Result$__init__impl__6qmjmw(createFailure(exception_2));
        }
        if (isBlank(answerText)) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception_3 = IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Answer cannot be blank');
          return Result$__init__impl__6qmjmw(createFailure(exception_3));
        }
        // Inline function 'kotlin.text.trim' call
        var tmp$ret$9 = toString_1(trim(isCharSequence(answerText) ? answerText : THROW_CCE()));
        var updated = will.copy$default_jc3t4w_k$(VOID, VOID, VOID, VOID, VOID, VOID, VOID, VOID, tmp$ret$9);
        this._publishedWills_1.set_82063s_k$(idx, updated);
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(updated);
        break $l$block_0;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  skipWill_hfc6i_k$(playerId) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        var status = this._playerWillStatus_1.get_wei43m_k$(playerId);
        if (!equals(status, WillStatus$PENDING$getInstance())) {
          // Inline function 'kotlin.Result$Companion.failure' call
          var exception = IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Will is not pending for player ' + playerId);
          return Result$__init__impl__6qmjmw(createFailure(exception));
        }
        var tmp0_0 = this._playerWillStatus_1;
        // Inline function 'kotlin.collections.set' call
        var value = WillStatus$SKIPPED$getInstance();
        tmp0_0.put_4fpzoq_k$(playerId, value);
        // Inline function 'kotlin.Result$Companion.success' call
        tmp$ret$0 = Result$__init__impl__6qmjmw(Unit$instance);
        break $l$block;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
  createClientView_lgmzm6_k$(playerId) {
    var tmp0 = this.lock_1;
    var tmp$ret$0;
    $l$block_5: {
      // Inline function 'com.detectivegenius.platform.locked' call
      tmp0.enter_h49n20_k$();
      try {
        // Inline function 'kotlin.collections.map' call
        var this_0 = this._players_1.get_values_ksazhn_k$();
        // Inline function 'kotlin.collections.mapTo' call
        var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
        var _iterator__ex2g4s = this_0.iterator_jk1svi_k$();
        while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
          var item = _iterator__ex2g4s.next_20eer_k$();
          var prog = this._playerProgress_1.get_wei43m_k$(item.id_1);
          var tmp1_safe_receiver = prog == null ? null : prog.solvedChallenges_1;
          var tmp2_elvis_lhs = tmp1_safe_receiver == null ? null : tmp1_safe_receiver.get_size_woubt6_k$();
          var tmp = tmp2_elvis_lhs == null ? 0 : tmp2_elvis_lhs;
          var tmp4_elvis_lhs = prog == null ? null : prog.ordinaryMistakesUsed_1;
          var tmp_0 = tmp4_elvis_lhs == null ? 0 : tmp4_elvis_lhs;
          var tmp_1 = this.phase_1.equals(GamePhase$FINISHED$getInstance()) ? item.role_1 : PlayerRole$DETECTIVE$getInstance();
          var tmp_2 = prog == null ? null : prog.eliminationReason_1;
          var tmp0_0 = this._publiclyRevealedPackages_1;
          var tmp$ret$5;
          $l$block_0: {
            // Inline function 'kotlin.collections.any' call
            var tmp_3;
            if (isInterface(tmp0_0, Collection)) {
              tmp_3 = tmp0_0.isEmpty_y1axqb_k$();
            } else {
              tmp_3 = false;
            }
            if (tmp_3) {
              tmp$ret$5 = false;
              break $l$block_0;
            }
            var _iterator__ex2g4s_0 = tmp0_0.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
              var element = _iterator__ex2g4s_0.next_20eer_k$();
              if (element.eliminatedPlayerId_1 === item.id_1) {
                tmp$ret$5 = true;
                break $l$block_0;
              }
            }
            tmp$ret$5 = false;
          }
          var tmp$ret$4 = new PlayerSummaryDto(item.id_1, item.nickname_1, item.avatarId_1, item.isReady_1, item.isConnected_1, item.isEliminated_1, tmp, tmp_0, tmp_1, tmp_2, tmp$ret$5);
          destination.add_utx5q5_k$(tmp$ret$4);
        }
        var playerSummaries = destination;
        var tmp_4;
        if (this.phase_1.equals(GamePhase$ANSWERING$getInstance())) {
          var authorId = this._assignedAnswererToAuthor_1.get_wei43m_k$(playerId);
          var tmp_5;
          if (!(authorId == null)) {
            // Inline function 'kotlin.collections.filter' call
            var tmp0_1 = this._questions_1;
            // Inline function 'kotlin.collections.filterTo' call
            var destination_0 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            var _iterator__ex2g4s_1 = tmp0_1.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
              var element_0 = _iterator__ex2g4s_1.next_20eer_k$();
              if (element_0.authorId_1 === authorId) {
                destination_0.add_utx5q5_k$(element_0);
              }
            }
            // Inline function 'kotlin.collections.map' call
            // Inline function 'kotlin.collections.mapTo' call
            var destination_1 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination_0, 10));
            var _iterator__ex2g4s_2 = destination_0.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
              var item_0 = _iterator__ex2g4s_2.next_20eer_k$();
              var tmp$ret$12 = new AssignedQuestionDto(item_0.id_1, item_0.text_1);
              destination_1.add_utx5q5_k$(tmp$ret$12);
            }
            tmp_5 = destination_1;
          } else {
            tmp_5 = emptyList();
          }
          tmp_4 = tmp_5;
        } else {
          tmp_4 = emptyList();
        }
        var assignedQuestions = tmp_4;
        var tmp_6;
        if (this.phase_1.equals(GamePhase$DISTRIBUTION$getInstance()) || this.phase_1.equals(GamePhase$INVESTIGATION$getInstance()) || this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          // Inline function 'kotlin.collections.filter' call
          var tmp0_2 = this._packages_1;
          // Inline function 'kotlin.collections.filterTo' call
          var destination_2 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
          var _iterator__ex2g4s_3 = tmp0_2.iterator_jk1svi_k$();
          while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
            var element_1 = _iterator__ex2g4s_3.next_20eer_k$();
            if (element_1.recipientIds_1.contains_aljjnj_k$(playerId)) {
              destination_2.add_utx5q5_k$(element_1);
            }
          }
          // Inline function 'kotlin.collections.map' call
          // Inline function 'kotlin.collections.mapTo' call
          var destination_3 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination_2, 10));
          var _iterator__ex2g4s_4 = destination_2.iterator_jk1svi_k$();
          while (_iterator__ex2g4s_4.hasNext_bitz1p_k$()) {
            var item_1 = _iterator__ex2g4s_4.next_20eer_k$();
            // Inline function 'kotlin.collections.mapNotNull' call
            var tmp0_3 = item_1.questionIds_1;
            // Inline function 'kotlin.collections.mapNotNullTo' call
            var destination_4 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            // Inline function 'kotlin.collections.forEach' call
            var _iterator__ex2g4s_5 = tmp0_3.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_5.hasNext_bitz1p_k$()) {
              var element_2 = _iterator__ex2g4s_5.next_20eer_k$();
              // Inline function 'kotlin.collections.find' call
              var tmp0_4 = this._questions_1;
              var tmp$ret$25;
              $l$block_1: {
                // Inline function 'kotlin.collections.firstOrNull' call
                var _iterator__ex2g4s_6 = tmp0_4.iterator_jk1svi_k$();
                while (_iterator__ex2g4s_6.hasNext_bitz1p_k$()) {
                  var element_3 = _iterator__ex2g4s_6.next_20eer_k$();
                  if (element_3.id_1 === element_2) {
                    tmp$ret$25 = element_3;
                    break $l$block_1;
                  }
                }
                tmp$ret$25 = null;
              }
              var tmp0_safe_receiver = tmp$ret$25;
              var tmp0_safe_receiver_0 = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.text_1;
              if (tmp0_safe_receiver_0 == null)
                null;
              else {
                // Inline function 'kotlin.let' call
                destination_4.add_utx5q5_k$(tmp0_safe_receiver_0);
              }
            }
            var qTexts = destination_4;
            // Inline function 'kotlin.collections.mapNotNull' call
            var tmp0_5 = item_1.questionIds_1;
            // Inline function 'kotlin.collections.mapNotNullTo' call
            var destination_5 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
            // Inline function 'kotlin.collections.forEach' call
            var _iterator__ex2g4s_7 = tmp0_5.iterator_jk1svi_k$();
            while (_iterator__ex2g4s_7.hasNext_bitz1p_k$()) {
              var element_4 = _iterator__ex2g4s_7.next_20eer_k$();
              // Inline function 'kotlin.collections.find' call
              var tmp0_6 = this._answers_1;
              var tmp$ret$35;
              $l$block_2: {
                // Inline function 'kotlin.collections.firstOrNull' call
                var _iterator__ex2g4s_8 = tmp0_6.iterator_jk1svi_k$();
                while (_iterator__ex2g4s_8.hasNext_bitz1p_k$()) {
                  var element_5 = _iterator__ex2g4s_8.next_20eer_k$();
                  if (element_5.questionId_1 === element_4) {
                    tmp$ret$35 = element_5;
                    break $l$block_2;
                  }
                }
                tmp$ret$35 = null;
              }
              var tmp0_safe_receiver_1 = tmp$ret$35;
              var tmp0_safe_receiver_2 = tmp0_safe_receiver_1 == null ? null : tmp0_safe_receiver_1.text_1;
              if (tmp0_safe_receiver_2 == null)
                null;
              else {
                // Inline function 'kotlin.let' call
                destination_5.add_utx5q5_k$(tmp0_safe_receiver_2);
              }
            }
            var aTexts = destination_5;
            var tmp$ret$18 = new ClientPackageDto(item_1.id_1, qTexts, aTexts);
            destination_3.add_utx5q5_k$(tmp$ret$18);
          }
          tmp_6 = destination_3;
        } else {
          tmp_6 = emptyList();
        }
        var receivedPackages = tmp_6;
        // Inline function 'kotlin.collections.filter' call
        var tmp0_7 = this._questions_1;
        // Inline function 'kotlin.collections.filterTo' call
        var destination_6 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var _iterator__ex2g4s_9 = tmp0_7.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_9.hasNext_bitz1p_k$()) {
          var element_6 = _iterator__ex2g4s_9.next_20eer_k$();
          if (element_6.authorId_1 === playerId) {
            destination_6.add_utx5q5_k$(element_6);
          }
        }
        // Inline function 'kotlin.collections.map' call
        // Inline function 'kotlin.collections.mapTo' call
        var destination_7 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination_6, 10));
        var _iterator__ex2g4s_10 = destination_6.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_10.hasNext_bitz1p_k$()) {
          var item_2 = _iterator__ex2g4s_10.next_20eer_k$();
          var tmp$ret$44 = new MyQuestionDto(item_2.text_1);
          destination_7.add_utx5q5_k$(tmp$ret$44);
        }
        var myQuestions = destination_7;
        // Inline function 'kotlin.collections.filter' call
        var tmp0_8 = this._answers_1;
        // Inline function 'kotlin.collections.filterTo' call
        var destination_8 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        var _iterator__ex2g4s_11 = tmp0_8.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_11.hasNext_bitz1p_k$()) {
          var element_7 = _iterator__ex2g4s_11.next_20eer_k$();
          if (element_7.answererId_1 === playerId) {
            destination_8.add_utx5q5_k$(element_7);
          }
        }
        // Inline function 'kotlin.collections.mapNotNull' call
        // Inline function 'kotlin.collections.mapNotNullTo' call
        var destination_9 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
        // Inline function 'kotlin.collections.forEach' call
        var _iterator__ex2g4s_12 = destination_8.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_12.hasNext_bitz1p_k$()) {
          var element_8 = _iterator__ex2g4s_12.next_20eer_k$();
          var tmp$ret$52;
          $l$block_4: {
            // Inline function 'kotlin.collections.find' call
            var tmp0_9 = this._questions_1;
            var tmp$ret$54;
            $l$block_3: {
              // Inline function 'kotlin.collections.firstOrNull' call
              var _iterator__ex2g4s_13 = tmp0_9.iterator_jk1svi_k$();
              while (_iterator__ex2g4s_13.hasNext_bitz1p_k$()) {
                var element_9 = _iterator__ex2g4s_13.next_20eer_k$();
                if (element_9.id_1 === element_8.questionId_1) {
                  tmp$ret$54 = element_9;
                  break $l$block_3;
                }
              }
              tmp$ret$54 = null;
            }
            var tmp0_elvis_lhs = tmp$ret$54;
            var tmp_7;
            if (tmp0_elvis_lhs == null) {
              tmp$ret$52 = null;
              break $l$block_4;
            } else {
              tmp_7 = tmp0_elvis_lhs;
            }
            var question = tmp_7;
            tmp$ret$52 = new MyAnswerDto(question.text_1, element_8.text_1);
          }
          var tmp0_safe_receiver_3 = tmp$ret$52;
          if (tmp0_safe_receiver_3 == null)
            null;
          else {
            // Inline function 'kotlin.let' call
            destination_9.add_utx5q5_k$(tmp0_safe_receiver_3);
          }
        }
        var myAnswers = destination_9;
        var progress = this._playerProgress_1.get_wei43m_k$(playerId);
        var isCurrentJoker = playerId === this.jokerPlayerId_1;
        var tmp_8;
        if (this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          var tmp0_elvis_lhs_0 = this.jokerPlayerId_1;
          tmp_8 = new JokerRevealDto(tmp0_elvis_lhs_0 == null ? '' : tmp0_elvis_lhs_0, this.jokerTarget_1, this.eligibleEliminationCount_1, this.gameWinnerType_1.equals(GameWinnerType$JOKER$getInstance()));
        } else {
          tmp_8 = null;
        }
        var jokerRevealDto = tmp_8;
        var tmp_9;
        if (equals(this._playerWillStatus_1.get_wei43m_k$(playerId), WillStatus$PENDING$getInstance()) && !this.phase_1.equals(GamePhase$FINISHED$getInstance())) {
          tmp_9 = new PendingWillDto(playerId, 45);
        } else {
          tmp_9 = null;
        }
        var pendingWillDto = tmp_9;
        // Inline function 'kotlin.collections.map' call
        var this_1 = this._publishedWills_1;
        // Inline function 'kotlin.collections.mapTo' call
        var destination_10 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_1, 10));
        var _iterator__ex2g4s_14 = this_1.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_14.hasNext_bitz1p_k$()) {
          var item_3 = _iterator__ex2g4s_14.next_20eer_k$();
          var tmp$ret$60 = new WillRecordDto(item_3.id_1, item_3.playerId_1, item_3.playerNickname_1, item_3.playerAvatarId_1, item_3.willType_1.name_1, item_3.targetPlayerId_1, item_3.targetPlayerNickname_1, item_3.payloadText_1, item_3.answerText_1, item_3.isSelfInference_1, item_3.submittedAt_1);
          destination_10.add_utx5q5_k$(tmp$ret$60);
        }
        var publishedWillsDto = destination_10;
        var tmp_10 = isCurrentJoker ? PlayerRole$JOKER$getInstance() : PlayerRole$DETECTIVE$getInstance();
        var tmp_11 = this.phase_1;
        var tmp_12 = this.roundState_1;
        var tmp2_safe_receiver = progress == null ? null : progress.solvedSuspects_1;
        var tmp_13;
        if (tmp2_safe_receiver == null) {
          tmp_13 = null;
        } else {
          // Inline function 'kotlin.collections.mapKeys' call
          // Inline function 'kotlin.collections.mapKeysTo' call
          var destination_11 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_31p40q_k$(mapCapacity(tmp2_safe_receiver.get_size_woubt6_k$()));
          // Inline function 'kotlin.collections.associateByTo' call
          var _iterator__ex2g4s_15 = tmp2_safe_receiver.get_entries_p20ztl_k$().iterator_jk1svi_k$();
          while (_iterator__ex2g4s_15.hasNext_bitz1p_k$()) {
            var element_10 = _iterator__ex2g4s_15.next_20eer_k$();
            var tmp_14 = element_10.get_key_18j28a_k$().name_1;
            var tmp$ret$65 = element_10.get_value_j01efc_k$();
            destination_11.put_4fpzoq_k$(tmp_14, tmp$ret$65);
          }
          tmp_13 = destination_11;
        }
        var tmp3_elvis_lhs = tmp_13;
        var tmp_15 = tmp3_elvis_lhs == null ? emptyMap() : tmp3_elvis_lhs;
        var tmp_16 = toList_0(this._publiclyRevealedPackages_1);
        var tmp5_elvis_lhs = progress == null ? null : progress.solvedChallenges_1;
        var tmp_17 = tmp5_elvis_lhs == null ? emptySet() : tmp5_elvis_lhs;
        var tmp7_elvis_lhs = progress == null ? null : progress.ordinaryMistakesUsed_1;
        var tmp_18 = tmp7_elvis_lhs == null ? 0 : tmp7_elvis_lhs;
        var tmp9_elvis_lhs = progress == null ? null : progress.ordinaryMistakesUsed_1;
        var tmp_19 = tmp9_elvis_lhs == null ? 0 : tmp9_elvis_lhs;
        var tmp11_elvis_lhs = progress == null ? null : progress.ordinaryMistakeAllowance_1;
        var tmp_20 = tmp11_elvis_lhs == null ? ValidationRules$instance.calculateInitialAllowance_wj300n_k$(coerceAtLeast(this.originalPlayerCount_1, 4), this.ruleSetVersion_1) : tmp11_elvis_lhs;
        var tmp13_elvis_lhs = progress == null ? null : progress.bonusMistakeAllowance_1;
        var tmp_21 = tmp13_elvis_lhs == null ? 0 : tmp13_elvis_lhs;
        var tmp15_elvis_lhs = progress == null ? null : progress.forfeitedAllowance_1;
        var tmp_22 = tmp15_elvis_lhs == null ? 0 : tmp15_elvis_lhs;
        var tmp17_elvis_lhs = progress == null ? null : progress.get_remainingMistakes_6klcqm_k$();
        var tmp_23 = tmp17_elvis_lhs == null ? 0 : tmp17_elvis_lhs;
        var tmp19_elvis_lhs = progress == null ? null : progress.get_totalMistakeAllowance_mipaxh_k$();
        var tmp_24 = tmp19_elvis_lhs == null ? ValidationRules$instance.calculateInitialAllowance_wj300n_k$(coerceAtLeast(this.originalPlayerCount_1, 4), this.ruleSetVersion_1) : tmp19_elvis_lhs;
        var tmp21_elvis_lhs = progress == null ? null : progress.jokerRewardGranted_1;
        var tmp_25 = tmp21_elvis_lhs == null ? false : tmp21_elvis_lhs;
        var tmp23_elvis_lhs = progress == null ? null : progress.get_isOnLastChance_taqd4s_k$();
        var tmp_26 = tmp23_elvis_lhs == null ? false : tmp23_elvis_lhs;
        var tmp25_elvis_lhs = progress == null ? null : progress.hasCorrectlyIdentifiedJoker_1;
        var tmp_27 = tmp25_elvis_lhs == null ? false : tmp25_elvis_lhs;
        var tmp27_elvis_lhs = progress == null ? null : progress.isEliminated_1;
        var tmp_28 = tmp27_elvis_lhs == null ? false : tmp27_elvis_lhs;
        tmp$ret$0 = new ClientPlayerViewDto(playerId, tmp_10, tmp_11, playerSummaries, tmp_12, assignedQuestions, myQuestions, myAnswers, tmp_15, receivedPackages, tmp_16, tmp_17, tmp_18, tmp_19, tmp_20, tmp_21, tmp_22, tmp_23, tmp_24, tmp_25, tmp_26, tmp_27, tmp_28, progress == null ? null : progress.eliminationReason_1, this.winnerPlayerId_1, this.roomPin_1, this.hostPlayerId_1, isCurrentJoker, isCurrentJoker ? this._jokerCompleteDatabase_1 : null, isCurrentJoker ? this._jokerLetter_1 : null, this.jokerTarget_1, this.eligibleEliminationCount_1, this._collectivePenaltyServed_1, this.jokerStatus_1.name_1, this.gameWinnerType_1.name_1, this.gameEndReason_1, jokerRevealDto, pendingWillDto, publishedWillsDto);
        break $l$block_5;
      }finally {
        tmp0.exit_v7dhv6_k$();
      }
    }
    return tmp$ret$0;
  }
}
class Lock$None {
  enter_h49n20_k$() {
  }
  exit_v7dhv6_k$() {
  }
}
class LocalTable {
  constructor(pin, hostId, seed) {
    this.engine_1 = new DetectiveGameEngine(pin, hostId, VOID, Random_0(seed), VOID, VOID, Lock$None$instance);
    // Inline function 'kotlin.collections.mutableListOf' call
    this.pending_1 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    this.lastRoundName_1 = 'ROUND_1';
    this.chatLog_1 = new ChatLog();
    this.counter_1 = 0;
  }
  addPlayer(playerId, nickname, avatarId) {
    // Inline function 'kotlin.text.trim' call
    var tmp$ret$0 = toString_1(trim(isCharSequence(nickname) ? nickname : THROW_CCE()));
    var tmp0_safe_receiver = Result$exceptionOrNull_impl_zaq091(this.engine_1.joinPlayer_piu7pu_k$(new Player(playerId, tmp$ret$0, avatarId, VOID, false, true)));
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.message;
  }
  setReady(playerId, isReady) {
    var tmp0_safe_receiver = Result$exceptionOrNull_impl_zaq091(this.engine_1.setPlayerReady_dkx770_k$(playerId, isReady));
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.message;
  }
  start(playerId) {
    var failure = Result$exceptionOrNull_impl_zaq091(this.engine_1.startGame_dmkti1_k$(playerId));
    if (!(failure == null))
      return failure.message;
    LocalTable$noteRoundChange(this, emptyList());
    return null;
  }
  questions(playerId, texts) {
    var tmp0_safe_receiver = Result$exceptionOrNull_impl_zaq091(this.engine_1.submitQuestions_ef4l50_k$(playerId, toList(texts)));
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.message;
  }
  answers(playerId, questionIds, texts) {
    if (!(questionIds.length === texts.length))
      return 'Every question needs exactly one answer';
    var map = toMap_0(zip(questionIds, texts));
    var failure = Result$exceptionOrNull_impl_zaq091(this.engine_1.submitAnswers_uijtlc_k$(playerId, map));
    if (!(failure == null))
      return failure.message;
    LocalTable$noteRoundChange(this, emptyList());
    return null;
  }
  guess(playerId, challengeType, suspectId, pairA, pairB) {
    var tmp0 = get_entries();
    var tmp$ret$0;
    $l$block: {
      // Inline function 'kotlin.collections.firstOrNull' call
      var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        // Inline function 'kotlin.text.uppercase' call
        // Inline function 'kotlin.js.asDynamic' call
        var tmp$ret$2 = challengeType.toUpperCase();
        if (element.name_1 === tmp$ret$2) {
          tmp$ret$0 = element;
          break $l$block;
        }
      }
      tmp$ret$0 = null;
    }
    var tmp0_elvis_lhs = tmp$ret$0;
    var tmp;
    if (tmp0_elvis_lhs == null) {
      return "Unknown challenge '" + challengeType + "'";
    } else {
      tmp = tmp0_elvis_lhs;
    }
    var type = tmp;
    var seats = this.engine_1.get_players_6wax4n_k$().get_keys_wop4xp_k$();
    if (!(suspectId == null) && !seats.contains_aljjnj_k$(suspectId))
      return 'That player is not in this room';
    var pair = !(pairA == null) && !(pairB == null) ? setOf_0([pairA, pairB]) : null;
    if (!(pair == null)) {
      if (!(pair.get_size_woubt6_k$() === 2))
        return 'A pair needs two different players';
      var tmp$ret$4;
      $l$block_1: {
        // Inline function 'kotlin.collections.any' call
        var tmp_0;
        if (isInterface(pair, Collection)) {
          tmp_0 = pair.isEmpty_y1axqb_k$();
        } else {
          tmp_0 = false;
        }
        if (tmp_0) {
          tmp$ret$4 = false;
          break $l$block_1;
        }
        var _iterator__ex2g4s_0 = pair.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
          var element_0 = _iterator__ex2g4s_0.next_20eer_k$();
          if (!seats.contains_aljjnj_k$(element_0)) {
            tmp$ret$4 = true;
            break $l$block_1;
          }
        }
        tmp$ret$4 = false;
      }
      if (tmp$ret$4)
        return 'That player is not in this room';
    }
    if (suspectId == null && pair == null)
      return 'A deduction needs a suspect';
    var result = this.engine_1.submitGuess_syc9w_k$(playerId, type, suspectId, pair);
    var now = LocalTable$now(this);
    if (result instanceof GuessValidationResult$Correct) {
      var tmp_1 = LocalTable$messageId(this);
      var tmp2_safe_receiver = this.engine_1.get_playerProgress_rcpa9j_k$().get_wei43m_k$(playerId);
      var tmp3_elvis_lhs = tmp2_safe_receiver == null ? null : tmp2_safe_receiver.ordinaryMistakesUsed_1;
      this.pending_1.add_utx5q5_k$(new ServerPacket$GuessResponse(tmp_1, now, type, true, tmp3_elvis_lhs == null ? 0 : tmp3_elvis_lhs, false, 'Correct deduction!'));
    } else {
      if (result instanceof GuessValidationResult$Incorrect)
        this.pending_1.add_utx5q5_k$(new ServerPacket$GuessResponse(LocalTable$messageId(this), now, type, false, result.currentMistakes_1, result.isEliminated_1, 'Incorrect deduction. Mistake recorded.'));
      else {
        if (result instanceof GuessValidationResult$AlreadySolved)
          return 'Mystery already solved.';
        else {
          if (result instanceof GuessValidationResult$PlayerEliminated)
            return 'Eliminated detectives cannot submit deductions.';
          else {
            if (result instanceof GuessValidationResult$InvalidSubmission)
              return result.reason_1;
            else {
              throwNoWhenBranchMatchedException(result);
            }
          }
        }
      }
    }
    LocalTable$noteRoundChange(this, emptyList());
    return null;
  }
  accuseJoker(playerId, accusedPlayerId) {
    var result = this.engine_1.submitJokerIdentification_6tqq5z_k$(playerId, accusedPlayerId);
    var tmp;
    if (result instanceof JokerIdentificationResult$Correct) {
      tmp = 'Golden Envelope: correct Joker identification. Bonus mistake allowance granted.';
    } else {
      if (result instanceof JokerIdentificationResult$IncorrectFirst) {
        tmp = 'Warning: incorrect identification. Unused bonus allowance forfeited.';
      } else {
        if (result instanceof JokerIdentificationResult$IncorrectSecondEliminated) {
          tmp = 'Elimination: second incorrect Joker identification.';
        } else {
          if (result instanceof JokerIdentificationResult$InvalidSubmission) {
            tmp = result.reason_1;
          } else {
            throwNoWhenBranchMatchedException(result);
          }
        }
      }
    }
    var message = tmp;
    this.pending_1.add_utx5q5_k$(new ServerPacket$JokerIdentificationResponse(LocalTable$messageId(this), LocalTable$now(this), result, message));
    if (result instanceof JokerIdentificationResult$InvalidSubmission)
      return message;
    LocalTable$noteRoundChange(this, emptyList());
    return null;
  }
  will(playerId, willType, targetPlayerId, payloadText, isSelfInference) {
    var tmp0 = get_entries_0();
    var tmp$ret$0;
    $l$block: {
      // Inline function 'kotlin.collections.firstOrNull' call
      var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
      while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
        var element = _iterator__ex2g4s.next_20eer_k$();
        // Inline function 'kotlin.text.uppercase' call
        // Inline function 'kotlin.js.asDynamic' call
        var tmp$ret$2 = willType.toUpperCase();
        if (element.name_1 === tmp$ret$2) {
          tmp$ret$0 = element;
          break $l$block;
        }
      }
      tmp$ret$0 = null;
    }
    var tmp0_elvis_lhs = tmp$ret$0;
    var tmp;
    if (tmp0_elvis_lhs == null) {
      return "Unknown will type '" + willType + "'";
    } else {
      tmp = tmp0_elvis_lhs;
    }
    var type = tmp;
    var failure = Result$exceptionOrNull_impl_zaq091(this.engine_1.submitWill_avybj1_k$(playerId, type, targetPlayerId, payloadText, isSelfInference));
    return failure == null ? null : failure.message;
  }
  answerWill(playerId, willId, answerText) {
    var tmp0_safe_receiver = Result$exceptionOrNull_impl_zaq091(this.engine_1.answerWillQuestion_s2mwth_k$(playerId, willId, answerText));
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.message;
  }
  skipWill(playerId) {
    var tmp0_safe_receiver = Result$exceptionOrNull_impl_zaq091(this.engine_1.skipWill_hfc6i_k$(playerId));
    return tmp0_safe_receiver == null ? null : tmp0_safe_receiver.message;
  }
  chat(senderId, recipientId, text) {
    var tmp0_elvis_lhs = this.engine_1.get_players_6wax4n_k$().get_wei43m_k$(senderId);
    var tmp;
    if (tmp0_elvis_lhs == null) {
      return 'That player is not in this room';
    } else {
      tmp = tmp0_elvis_lhs;
    }
    var sender = tmp;
    if (!(recipientId == null) && recipientId === senderId) {
      return 'A private line needs somebody else to read it';
    }
    if (!(recipientId == null) && this.engine_1.get_players_6wax4n_k$().get_wei43m_k$(recipientId) == null) {
      return 'That player is not in this room';
    }
    if (this.chatLog_1.post_3g48lb_k$(LocalTable$messageId(this), sender.id_1, sender.nickname_1, sender.avatarId_1, recipientId, text, LocalTable$now(this)) == null) {
      var tmp_0;
      // Inline function 'kotlin.text.trim' call
      // Inline function 'kotlin.text.isEmpty' call
      var this_0 = toString_1(trim(isCharSequence(text) ? text : THROW_CCE()));
      if (charSequenceLength(this_0) === 0) {
        tmp_0 = 'A chat line cannot be empty';
      } else {
        tmp_0 = 'That chat line is too long';
      }
      return tmp_0;
    }
    return null;
  }
  tick(nowEpochMillis) {
    if (!this.engine_1.phase_1.equals(GamePhase$INVESTIGATION$getInstance()))
      return '0';
    var now = numberToLong(nowEpochMillis);
    if (!this.engine_1.isRoundTimedOut_5w0kjr_k$(now))
      return '0';
    var eliminated = this.engine_1.evaluateRoundTimeout_nfdxmd_k$(this.engine_1.currentRound_1);
    LocalTable$noteRoundChange(this, eliminated);
    return eliminated.get_size_woubt6_k$().toString();
  }
  view(playerId) {
    return Json$instance.write_l0kvc0_k$(WireEncoding$instance.encodeView_egqj4v_k$(this.engine_1.createClientView_lgmzm6_k$(playerId), this.chatLog_1.visibleTo_wja6kt_k$(playerId)));
  }
  drainEvents() {
    // Inline function 'kotlin.collections.map' call
    var this_0 = this.pending_1;
    // Inline function 'kotlin.collections.mapTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
    var _iterator__ex2g4s = this_0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var item = _iterator__ex2g4s.next_20eer_k$();
      var tmp$ret$2 = WireEncoding$instance.encodeEvent_7wp9k5_k$(item);
      destination.add_utx5q5_k$(tmp$ret$2);
    }
    var encoded = destination;
    this.pending_1.clear_j9egeb_k$();
    return Json$instance.write_l0kvc0_k$(encoded);
  }
  phase() {
    return this.engine_1.phase_1.name_1;
  }
  roomPin() {
    return this.engine_1.roomPin_1;
  }
}
class Json {
  write_l0kvc0_k$(value) {
    var out = StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$();
    Json$writeValue(this, out, value);
    return out.toString();
  }
}
class Rulebook {
  jokerTarget(playerCount) {
    return ValidationRules$instance.calculateJokerTarget_j62b22_k$(playerCount);
  }
  collectiveWave(playerCount) {
    return ValidationRules$instance.calculateCollectiveWaveSize_hvncly_k$(playerCount);
  }
  initialAllowance(playerCount) {
    return ValidationRules$instance.calculateInitialAllowance$default_1mshjg_k$(playerCount);
  }
  maximumAllowance(playerCount) {
    return ValidationRules$instance.calculateMaximumAllowance$default_xb7m7c_k$(playerCount);
  }
  jokerReward() {
    return 1;
  }
  minPlayers() {
    return 4;
  }
  maxPlayers() {
    return 20;
  }
  seatCounts() {
    // Inline function 'kotlin.collections.mutableListOf' call
    var counts = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    var seats = 4;
    while (seats <= 20) {
      if ((seats % 2 | 0) === 0) {
        counts.add_utx5q5_k$(seats);
      }
      seats = seats + 1 | 0;
    }
    // Inline function 'kotlin.collections.toTypedArray' call
    return copyToArray(counts);
  }
}
//endregion
function UnsupportedOperationException$init_kotlin_UnsupportedOperationException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function IllegalArgumentException$init_kotlin_IllegalArgumentException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function NoSuchElementException$init_kotlin_NoSuchElementException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function IndexOutOfBoundsException$init_kotlin_IndexOutOfBoundsException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function IllegalStateException$init_kotlin_IllegalStateException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function RuntimeException$init_kotlin_RuntimeException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_2);
}
function Exception$init_kotlin_Exception(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_1);
}
function ConcurrentModificationException$init_kotlin_ConcurrentModificationException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function ArithmeticException$init_kotlin_ArithmeticException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function Error$init_kotlin_Error(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_1);
}
function NoClassDefFoundError$init_kotlin_NoClassDefFoundError(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_2);
}
function ExceptionInInitializerError$init_kotlin_ExceptionInInitializerError(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_2);
}
function NullPointerException$init_kotlin_NullPointerException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function ClassCastException$init_kotlin_ClassCastException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function staticInitializationFailure(reason, className) {
  if (reason instanceof Error_0)
    throw reason;
  else {
    if (reason == null) {
      var tmp;
      if (className == null) {
        tmp = null;
      } else {
        // Inline function 'kotlin.let' call
        tmp = 'class ' + className;
      }
      var tmp2_elvis_lhs = tmp;
      var message = 'Could not initialize ' + (tmp2_elvis_lhs == null ? 'file' : tmp2_elvis_lhs);
      throw NoClassDefFoundError.new_kotlin_NoClassDefFoundError_ppwr2k_k$(message);
    } else {
      throw ExceptionInInitializerError.new_kotlin_ExceptionInInitializerError_ety30s_k$(reason);
    }
  }
}
function isWhitespace(_this__u8e3s4) {
  // Inline function 'kotlin.code' call
  var tmp$ret$0 = Char$toInt_impl_972ymf(_this__u8e3s4);
  return isWhitespaceImpl(tmp$ret$0);
}
function indexOf(_this__u8e3s4, element) {
  if (element == null) {
    var inductionVariable = 0;
    var last = _this__u8e3s4.length - 1 | 0;
    if (inductionVariable <= last)
      do {
        var index = inductionVariable;
        inductionVariable = inductionVariable + 1 | 0;
        if (_this__u8e3s4[index] == null) {
          return index;
        }
      }
       while (inductionVariable <= last);
  } else {
    var inductionVariable_0 = 0;
    var last_0 = _this__u8e3s4.length - 1 | 0;
    if (inductionVariable_0 <= last_0)
      do {
        var index_0 = inductionVariable_0;
        inductionVariable_0 = inductionVariable_0 + 1 | 0;
        if (equals(element, _this__u8e3s4[index_0])) {
          return index_0;
        }
      }
       while (inductionVariable_0 <= last_0);
  }
  return -1;
}
function joinToString(_this__u8e3s4, separator, prefix, postfix, limit, truncated, transform) {
  separator = separator === VOID ? ', ' : separator;
  prefix = prefix === VOID ? '' : prefix;
  postfix = postfix === VOID ? '' : postfix;
  limit = limit === VOID ? -1 : limit;
  truncated = truncated === VOID ? '...' : truncated;
  transform = transform === VOID ? null : transform;
  return joinTo(_this__u8e3s4, StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$(), separator, prefix, postfix, limit, truncated, transform).toString();
}
function joinTo(_this__u8e3s4, buffer, separator, prefix, postfix, limit, truncated, transform) {
  separator = separator === VOID ? ', ' : separator;
  prefix = prefix === VOID ? '' : prefix;
  postfix = postfix === VOID ? '' : postfix;
  limit = limit === VOID ? -1 : limit;
  truncated = truncated === VOID ? '...' : truncated;
  transform = transform === VOID ? null : transform;
  buffer.append_jgojdo_k$(prefix);
  var count = 0;
  var inductionVariable = 0;
  var last = _this__u8e3s4.length;
  $l$loop: while (inductionVariable < last) {
    var element = _this__u8e3s4[inductionVariable];
    inductionVariable = inductionVariable + 1 | 0;
    count = count + 1 | 0;
    if (count > 1) {
      buffer.append_jgojdo_k$(separator);
    }
    if (limit < 0 || count <= limit) {
      appendElement(buffer, element, transform);
    } else
      break $l$loop;
  }
  if (limit >= 0 && count > limit) {
    buffer.append_jgojdo_k$(truncated);
  }
  buffer.append_jgojdo_k$(postfix);
  return buffer;
}
function toList(_this__u8e3s4) {
  switch (_this__u8e3s4.length) {
    case 0:
      var tmp = emptyList();
      break;
    case 1:
      tmp = listOf(_this__u8e3s4[0]);
      break;
    default:
      // Inline function 'kotlin.collections.copyOf' call

      // Inline function 'kotlin.collections.copyOf' call

      // Inline function 'kotlin.js.asDynamic' call

      var tmp$ret$0 = _this__u8e3s4.slice();
      tmp = asList(tmp$ret$0);
      break;
  }
  return tmp;
}
function zip(_this__u8e3s4, other) {
  // Inline function 'kotlin.collections.zip' call
  var tmp0 = _this__u8e3s4.length;
  // Inline function 'kotlin.comparisons.minOf' call
  var b = other.length;
  var size = Math.min(tmp0, b);
  var list = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(size);
  var inductionVariable = 0;
  if (inductionVariable < size)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      var tmp0_0 = _this__u8e3s4[i];
      var t2 = other[i];
      var tmp$ret$2 = to(tmp0_0, t2);
      list.add_utx5q5_k$(tmp$ret$2);
    }
     while (inductionVariable < size);
  return list;
}
function toSet(_this__u8e3s4) {
  switch (_this__u8e3s4.length) {
    case 0:
      return emptySet();
    case 1:
      return setOf(_this__u8e3s4[0]);
    default:
      return toCollection(_this__u8e3s4, LinkedHashSet.new_kotlin_collections_LinkedHashSet_wmub5z_k$(mapCapacity(_this__u8e3s4.length)));
  }
}
function toCollection(_this__u8e3s4, destination) {
  var inductionVariable = 0;
  var last = _this__u8e3s4.length;
  while (inductionVariable < last) {
    var item = _this__u8e3s4[inductionVariable];
    inductionVariable = inductionVariable + 1 | 0;
    destination.add_utx5q5_k$(item);
  }
  return destination;
}
function getOrNull(_this__u8e3s4, index) {
  return (0 <= index ? index <= (_this__u8e3s4.length - 1 | 0) : false) ? _this__u8e3s4[index] : null;
}
function joinToString_0(_this__u8e3s4, separator, prefix, postfix, limit, truncated, transform) {
  separator = separator === VOID ? ', ' : separator;
  prefix = prefix === VOID ? '' : prefix;
  postfix = postfix === VOID ? '' : postfix;
  limit = limit === VOID ? -1 : limit;
  truncated = truncated === VOID ? '...' : truncated;
  transform = transform === VOID ? null : transform;
  return joinTo_0(_this__u8e3s4, StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$(), separator, prefix, postfix, limit, truncated, transform).toString();
}
function joinTo_0(_this__u8e3s4, buffer, separator, prefix, postfix, limit, truncated, transform) {
  separator = separator === VOID ? ', ' : separator;
  prefix = prefix === VOID ? '' : prefix;
  postfix = postfix === VOID ? '' : postfix;
  limit = limit === VOID ? -1 : limit;
  truncated = truncated === VOID ? '...' : truncated;
  transform = transform === VOID ? null : transform;
  buffer.append_jgojdo_k$(prefix);
  var count = 0;
  var _iterator__ex2g4s = _this__u8e3s4.iterator_jk1svi_k$();
  $l$loop: while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var element = _iterator__ex2g4s.next_20eer_k$();
    count = count + 1 | 0;
    if (count > 1) {
      buffer.append_jgojdo_k$(separator);
    }
    if (limit < 0 || count <= limit) {
      appendElement(buffer, element, transform);
    } else
      break $l$loop;
  }
  if (limit >= 0 && count > limit) {
    buffer.append_jgojdo_k$(truncated);
  }
  buffer.append_jgojdo_k$(postfix);
  return buffer;
}
function toList_0(_this__u8e3s4) {
  if (isInterface(_this__u8e3s4, Collection)) {
    switch (_this__u8e3s4.get_size_woubt6_k$()) {
      case 0:
        var tmp = emptyList();
        break;
      case 1:
        var tmp_0;
        if (isInterface(_this__u8e3s4, KtList)) {
          tmp_0 = _this__u8e3s4.get_c1px32_k$(0);
        } else {
          tmp_0 = _this__u8e3s4.iterator_jk1svi_k$().next_20eer_k$();
        }

        tmp = listOf(tmp_0);
        break;
      default:
        tmp = toMutableList_0(_this__u8e3s4);
        break;
    }
    return tmp;
  }
  return optimizeReadOnlyList(toMutableList(_this__u8e3s4));
}
function toSet_0(_this__u8e3s4) {
  if (isInterface(_this__u8e3s4, Collection)) {
    switch (_this__u8e3s4.get_size_woubt6_k$()) {
      case 0:
        var tmp = emptySet();
        break;
      case 1:
        var tmp_0;
        if (isInterface(_this__u8e3s4, KtList)) {
          tmp_0 = _this__u8e3s4.get_c1px32_k$(0);
        } else {
          tmp_0 = _this__u8e3s4.iterator_jk1svi_k$().next_20eer_k$();
        }

        tmp = setOf(tmp_0);
        break;
      default:
        tmp = toCollection_0(_this__u8e3s4, LinkedHashSet.new_kotlin_collections_LinkedHashSet_wmub5z_k$(mapCapacity(_this__u8e3s4.get_size_woubt6_k$())));
        break;
    }
    return tmp;
  }
  return optimizeReadOnlySet(toCollection_0(_this__u8e3s4, LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$()));
}
function first(_this__u8e3s4) {
  if (_this__u8e3s4.isEmpty_y1axqb_k$())
    throw NoSuchElementException.new_kotlin_NoSuchElementException_eborbh_k$('List is empty.');
  return _this__u8e3s4.get_c1px32_k$(0);
}
function firstOrNull(_this__u8e3s4) {
  if (isInterface(_this__u8e3s4, KtList)) {
    if (_this__u8e3s4.isEmpty_y1axqb_k$())
      return null;
    else
      return _this__u8e3s4.get_c1px32_k$(0);
  } else {
    var iterator = _this__u8e3s4.iterator_jk1svi_k$();
    if (!iterator.hasNext_bitz1p_k$())
      return null;
    return iterator.next_20eer_k$();
  }
}
function distinct(_this__u8e3s4) {
  return toList_0(toMutableSet(_this__u8e3s4));
}
function random(_this__u8e3s4, random) {
  if (_this__u8e3s4.isEmpty_y1axqb_k$())
    throw NoSuchElementException.new_kotlin_NoSuchElementException_eborbh_k$('Collection is empty.');
  return elementAt(_this__u8e3s4, random.nextInt_kn2qxo_k$(_this__u8e3s4.get_size_woubt6_k$()));
}
function toMutableList(_this__u8e3s4) {
  if (isInterface(_this__u8e3s4, Collection))
    return toMutableList_0(_this__u8e3s4);
  return toCollection_0(_this__u8e3s4, ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$());
}
function shuffle(_this__u8e3s4, random) {
  var inductionVariable = get_lastIndex(_this__u8e3s4);
  if (1 <= inductionVariable)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + -1 | 0;
      var j = random.nextInt_kn2qxo_k$(i + 1 | 0);
      _this__u8e3s4.set_82063s_k$(j, _this__u8e3s4.set_82063s_k$(i, _this__u8e3s4.get_c1px32_k$(j)));
    }
     while (1 <= inductionVariable);
}
function toMutableList_0(_this__u8e3s4) {
  return ArrayList.new_kotlin_collections_ArrayList_603np_k$(_this__u8e3s4);
}
function toCollection_0(_this__u8e3s4, destination) {
  var _iterator__ex2g4s = _this__u8e3s4.iterator_jk1svi_k$();
  while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var item = _iterator__ex2g4s.next_20eer_k$();
    destination.add_utx5q5_k$(item);
  }
  return destination;
}
function toMutableSet(_this__u8e3s4) {
  var tmp;
  if (isInterface(_this__u8e3s4, Collection)) {
    tmp = LinkedHashSet.new_kotlin_collections_LinkedHashSet_2u8q9r_k$(_this__u8e3s4);
  } else {
    tmp = toCollection_0(_this__u8e3s4, LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$());
  }
  return tmp;
}
function elementAt(_this__u8e3s4, index) {
  if (isInterface(_this__u8e3s4, KtList))
    return _this__u8e3s4.get_c1px32_k$(index);
  return elementAtOrElse(_this__u8e3s4, index, elementAt$lambda(index));
}
function elementAtOrElse(_this__u8e3s4, index, defaultValue) {
  if (isInterface(_this__u8e3s4, KtList)) {
    // Inline function 'kotlin.collections.getOrElse' call
    return (0 <= index ? index < _this__u8e3s4.get_size_woubt6_k$() : false) ? _this__u8e3s4.get_c1px32_k$(index) : defaultValue(index);
  }
  if (index < 0)
    return defaultValue(index);
  var iterator = _this__u8e3s4.iterator_jk1svi_k$();
  var count = 0;
  while (iterator.hasNext_bitz1p_k$()) {
    var element = iterator.next_20eer_k$();
    var _unary__edvuaz = count;
    count = _unary__edvuaz + 1 | 0;
    if (index === _unary__edvuaz)
      return element;
  }
  return defaultValue(index);
}
function elementAt$lambda($index) {
  return (it) => {
    throw IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_ddr8db_k$("Collection doesn't contain element at index " + $index + '.');
  };
}
function coerceAtMost(_this__u8e3s4, maximumValue) {
  return _this__u8e3s4 > maximumValue ? maximumValue : _this__u8e3s4;
}
function coerceAtLeast(_this__u8e3s4, minimumValue) {
  return _this__u8e3s4 < minimumValue ? minimumValue : _this__u8e3s4;
}
function coerceIn(_this__u8e3s4, minimumValue, maximumValue) {
  if (minimumValue > maximumValue)
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Cannot coerce value to an empty range: maximum ' + maximumValue.toString() + ' is less than minimum ' + minimumValue.toString() + '.');
  if (_this__u8e3s4 < minimumValue)
    return minimumValue;
  if (_this__u8e3s4 > maximumValue)
    return maximumValue;
  return _this__u8e3s4;
}
function plus(_this__u8e3s4, element) {
  var result = LinkedHashSet.new_kotlin_collections_LinkedHashSet_wmub5z_k$(mapCapacity(_this__u8e3s4.get_size_woubt6_k$() + 1 | 0));
  result.addAll_4lah1e_k$(_this__u8e3s4);
  result.add_utx5q5_k$(element);
  return result;
}
var Char$Companion$instance;
function Char$Companion$getInstance() {
  Char$static_init();
  return Char$Companion$instance;
}
var Char$static_init_state;
function Char$static_init() {
  var state = Char$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(Char);
  }
  Char$static_init_state = 0;
  try {
    if (Char$Companion$instance === VOID)
      new Char$Companion();
  } catch ($p) {
    var reason = $p;
    Char$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function Char$__init__impl__fq95zl(value) {
  Char$static_init();
  return value;
}
function Char$_get_value__jhhj6a($this) {
  return $this;
}
function Char$compareTo_impl_dm7mnv($this, other) {
  return Char$_get_value__jhhj6a($this) - Char$_get_value__jhhj6a(other) | 0;
}
function Char$compareTo_impl_dm7mnv_0($this, other) {
  var tmp = ensureNotNull(other);
  return Char$compareTo_impl_dm7mnv($this.value_1, tmp instanceof Char ? tmp.value_1 : THROW_CCE());
}
function Char$toInt_impl_972ymf($this) {
  return Char$_get_value__jhhj6a($this);
}
function toString($this) {
  // Inline function 'kotlin.js.unsafeCast' call
  return String.fromCharCode(Char$_get_value__jhhj6a($this));
}
function Char$equals_impl_ep056o($this, other) {
  if (!(other instanceof Char))
    return false;
  return Char$_get_value__jhhj6a($this) === Char$_get_value__jhhj6a(other.value_1);
}
function Char$hashCode_impl_sv5zx8($this) {
  return Char$_get_value__jhhj6a($this);
}
var Enum$Companion$instance;
function toString_0(_this__u8e3s4) {
  var tmp1_elvis_lhs = _this__u8e3s4 == null ? null : toString_1(_this__u8e3s4);
  return tmp1_elvis_lhs == null ? 'null' : tmp1_elvis_lhs;
}
function get_buf() {
  _init_properties_bitUtils_kt__nfcg4k();
  return buf;
}
var buf;
function get_bufFloat64() {
  _init_properties_bitUtils_kt__nfcg4k();
  return bufFloat64;
}
var bufFloat64;
var bufFloat32;
function get_bufInt32() {
  _init_properties_bitUtils_kt__nfcg4k();
  return bufInt32;
}
var bufInt32;
function get_lowIndex() {
  _init_properties_bitUtils_kt__nfcg4k();
  return lowIndex;
}
var lowIndex;
function get_highIndex() {
  _init_properties_bitUtils_kt__nfcg4k();
  return highIndex;
}
var highIndex;
function getNumberHashCode(obj) {
  _init_properties_bitUtils_kt__nfcg4k();
  var value = isNaN_0(obj) ? NaN : obj;
  // Inline function 'kotlin.js.jsBitwiseOr' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  if ((value | 0) === value) {
    return numberToInt(value);
  }
  get_bufFloat64()[0] = value;
  return imul_0(get_bufInt32()[get_highIndex()], 31) + get_bufInt32()[get_lowIndex()] | 0;
}
var properties_initialized_bitUtils_kt_i2bo3e;
function _init_properties_bitUtils_kt__nfcg4k() {
  var state = properties_initialized_bitUtils_kt_i2bo3e;
  if (!state)
    return Unit$instance;
  if (state === 2)
    staticInitializationFailureWithClassName();
  properties_initialized_bitUtils_kt_i2bo3e = 0;
  try {
    buf = new ArrayBuffer(8);
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    bufFloat64 = new Float64Array(get_buf());
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    bufFloat32 = new Float32Array(get_buf());
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    bufInt32 = new Int32Array(get_buf());
    // Inline function 'kotlin.run' call
    get_bufFloat64()[0] = -1.0;
    lowIndex = !(get_bufInt32()[0] === 0) ? 1 : 0;
    highIndex = 1 - get_lowIndex() | 0;
  } catch ($p) {
    var reason = $p;
    properties_initialized_bitUtils_kt_i2bo3e = 2;
    staticInitializationFailure(reason);
  }
}
function get_ONE() {
  return ONE;
}
var ONE;
var ToStringTable;
function toNumber(_this__u8e3s4) {
  // Inline function 'kotlin.uintToDouble' call
  return highBits(_this__u8e3s4) * 4.294967296E9 + (lowBits(_this__u8e3s4) >>> 0);
}
function toStringImpl(_this__u8e3s4, radix) {
  var low = lowBits(_this__u8e3s4);
  var high = highBits(_this__u8e3s4);
  if (low >> 31 === high) {
    // Inline function 'kotlin.js.internal.boxedLong.jsToString' call
    return low.toString(radix);
  } else if (((high ^ high >> 10) & -2097152) === 0) {
    // Inline function 'kotlin.js.internal.boxedLong.jsToString' call
    return toNumber(_this__u8e3s4).toString(radix);
  } else {
    if (high >= 0) {
      return ulongToStringLarge(_this__u8e3s4, radix);
    } else {
      return '-' + ulongToStringLarge(negate(_this__u8e3s4), radix);
    }
  }
}
function fromInt(value) {
  // Inline function 'kotlin.js.unsafeCast' call
  return longFromTwoInts(value, value >> 31);
}
function makeToStringTable() {
  // Inline function 'kotlin.arrayOfNulls' call
  var r = Array(37);
  var inductionVariable = 2;
  if (inductionVariable <= 36)
    do {
      var base = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      var barrier = 1073741824 / base | 0;
      var d = base;
      var w = 1;
      var paddingZeros = '0';
      while (d <= barrier) {
        d = imul_0(d, base);
        w = w + 1 | 0;
        paddingZeros = paddingZeros + '0';
      }
      var mHat = 1.0 / d + 2.6469779601696886E-23;
      r[base] = new ToStringTableEntry(w, d, mHat, paddingZeros);
    }
     while (inductionVariable <= 36);
  return r;
}
function ulongToStringLarge(value, base) {
  var entry = ensureNotNull(ToStringTable[base]);
  var d = entry.d_1;
  var aHat = ulongToDouble(value);
  // Inline function 'kotlin.math.floor' call
  var x = aHat * entry.mHat_1;
  var qHat = Math.floor(x);
  var tmp = convertToInt(value);
  // Inline function 'kotlin.js.internal.boxedLong.jsToInt32' call
  var tmp$ret$1 = qHat | 0;
  var rHat = tmp - imul_0(d, tmp$ret$1) | 0;
  if (rHat < 0) {
    qHat = qHat - 1.0;
    rHat = rHat + d | 0;
  }
  // Inline function 'kotlin.js.internal.boxedLong.jsToString' call
  var qStr = qHat.toString(base);
  // Inline function 'kotlin.js.internal.boxedLong.jsToString' call
  var rStr = rHat.toString(base);
  return qStr + substring(entry.paddingZeros_1, rStr.length) + rStr;
}
function negate(_this__u8e3s4) {
  var rlow = -lowBits(_this__u8e3s4) | 0;
  // Inline function 'kotlin.js.internal.boxedLong.boolToInt' call
  var rhigh = (-highBits(_this__u8e3s4) | 0) - (!(rlow === 0) | 0) | 0;
  return longFromTwoInts(rlow, rhigh);
}
function ulongToDouble(value) {
  var tmp0 = convertToInt(value);
  // Inline function 'kotlin.js.internal.boxedLong.toUnsignedNumber' call
  // Inline function 'kotlin.uintToDouble' call
  // Inline function 'kotlin.uintToDouble' call
  return (convertToInt(shiftRightUnsigned(value, 32)) >>> 0) * 4.294967296E9 + (tmp0 >>> 0);
}
function charSequenceGet(a, index) {
  var tmp;
  if (isString(a)) {
    tmp = charCodeAt(a, index);
  } else {
    tmp = a.get_kdzpvg_k$(index);
  }
  return tmp;
}
function isString(a) {
  return typeof a === 'string';
}
function charCodeAt(_this__u8e3s4, index) {
  // Inline function 'kotlin.js.asDynamic' call
  return _this__u8e3s4.charCodeAt(index);
}
function charSequenceLength(a) {
  var tmp;
  if (isString(a)) {
    // Inline function 'kotlin.js.asDynamic' call
    // Inline function 'kotlin.js.unsafeCast' call
    tmp = a.length;
  } else {
    tmp = a.get_length_g42xv3_k$();
  }
  return tmp;
}
function charSequenceSubSequence(a, startIndex, endIndex) {
  var tmp;
  if (isString(a)) {
    tmp = substring_0(a, startIndex, endIndex);
  } else {
    tmp = a.subSequence_hm5hnj_k$(startIndex, endIndex);
  }
  return tmp;
}
function arrayToString(array) {
  return joinToString(array, ', ', '[', ']', VOID, VOID, arrayToString$lambda);
}
function contentEqualsInternal(_this__u8e3s4, other) {
  // Inline function 'kotlin.js.asDynamic' call
  var a = _this__u8e3s4;
  // Inline function 'kotlin.js.asDynamic' call
  var b = other;
  if (a === b)
    return true;
  if (a == null || b == null || !isArrayish(b) || a.length != b.length)
    return false;
  var inductionVariable = 0;
  var last = a.length;
  if (inductionVariable < last)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      if (!equals(a[i], b[i])) {
        return false;
      }
    }
     while (inductionVariable < last);
  return true;
}
function contentHashCodeInternal(_this__u8e3s4) {
  // Inline function 'kotlin.js.asDynamic' call
  var a = _this__u8e3s4;
  if (a == null)
    return 0;
  var result = 1;
  var inductionVariable = 0;
  var last = a.length;
  if (inductionVariable < last)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      result = imul_0(result, 31) + hashCode(a[i]) | 0;
    }
     while (inductionVariable < last);
  return result;
}
function arrayToString$lambda(it) {
  return toString_1(it);
}
function compareTo_0(a, b) {
  switch (typeof a) {
    case 'number':
      var tmp;
      if (typeof b === 'number') {
        tmp = doubleCompareTo(a, b);
      } else {
        if (!(b == null) && typeof b === 'bigint') {
          tmp = doubleCompareTo(a, toNumber_0(b));
        } else {
          tmp = primitiveCompareTo(a, b);
        }
      }

      var tmp_0 = tmp;
      break;
    case 'string':
    case 'boolean':
    case 'bigint':
      tmp_0 = primitiveCompareTo(a, b);
      break;
    default:
      tmp_0 = compareToDoNotIntrinsicify(a, b);
      break;
  }
  return tmp_0;
}
function doubleCompareTo(a, b) {
  var tmp;
  if (a < b) {
    tmp = -1;
  } else if (a > b) {
    tmp = 1;
  } else if (a === b) {
    var tmp_0;
    if (a !== 0) {
      tmp_0 = 0;
    } else {
      // Inline function 'kotlin.js.asDynamic' call
      var ia = 1 / a;
      var tmp_1;
      // Inline function 'kotlin.js.asDynamic' call
      if (ia === 1 / b) {
        tmp_1 = 0;
      } else {
        if (ia < 0) {
          tmp_1 = -1;
        } else {
          tmp_1 = 1;
        }
      }
      tmp_0 = tmp_1;
    }
    tmp = tmp_0;
  } else if (a !== a) {
    tmp = b !== b ? 0 : 1;
  } else {
    tmp = -1;
  }
  return tmp;
}
function primitiveCompareTo(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
function compareToDoNotIntrinsicify(a, b) {
  return a.compareTo_hpufkf_k$(b);
}
function identityHashCode(obj) {
  return getObjectHashCode(obj);
}
function defineProp(obj, name, getter, setter, enumerable) {
  return Object.defineProperty(obj, name, {configurable: true, get: getter, set: setter, enumerable: enumerable});
}
function getObjectHashCode(obj) {
  // Inline function 'kotlin.js.jsIn' call
  if (!('kotlinHashCodeValue$' in obj)) {
    var hash = calculateRandomHash();
    var descriptor = new Object();
    descriptor.value = hash;
    descriptor.enumerable = false;
    Object.defineProperty(obj, 'kotlinHashCodeValue$', descriptor);
  }
  // Inline function 'kotlin.js.unsafeCast' call
  return obj['kotlinHashCodeValue$'];
}
function calculateRandomHash() {
  // Inline function 'kotlin.js.jsBitwiseOr' call
  return Math.random() * 4.294967296E9 | 0;
}
function toString_1(o) {
  var tmp;
  if (o == null) {
    tmp = 'null';
  } else if (isArrayish(o)) {
    tmp = '[...]';
  } else if (!(typeof o.toString === 'function')) {
    tmp = anyToString(o);
  } else {
    // Inline function 'kotlin.js.unsafeCast' call
    tmp = o.toString();
  }
  return tmp;
}
function anyToString(o) {
  return Object.prototype.toString.call(o);
}
function equals(obj1, obj2) {
  if (obj1 == null) {
    return obj2 == null;
  }
  if (obj2 == null) {
    return false;
  }
  if (typeof obj1 === 'object' && typeof obj1.equals === 'function') {
    return obj1.equals(obj2);
  }
  if (obj1 !== obj1) {
    return obj2 !== obj2;
  }
  if (typeof obj1 === 'number' && typeof obj2 === 'number') {
    var tmp;
    if (obj1 === obj2) {
      var tmp_0;
      if (obj1 !== 0) {
        tmp_0 = true;
      } else {
        // Inline function 'kotlin.js.asDynamic' call
        // Inline function 'kotlin.js.asDynamic' call
        tmp_0 = 1 / obj1 === 1 / obj2;
      }
      tmp = tmp_0;
    } else {
      tmp = false;
    }
    return tmp;
  }
  if (isCallableReference(obj1) && isCallableReference(obj2)) {
    if (obj1 === obj2)
      return true;
    if (obj1.$id != obj2.$id)
      return false;
    if (obj1.$flags != obj2.$flags)
      return false;
    if (obj1.$arity != obj2.$arity)
      return false;
    if (obj1.$bound == null && obj2.$bound == null)
      return true;
    if (obj1.$bound === obj2.$bound)
      return true;
    if (!isJsArray(obj1.$bound) || !isJsArray(obj2.$bound))
      return false;
    // Inline function 'kotlin.js.unsafeCast' call
    var bound1 = obj1.$bound;
    // Inline function 'kotlin.js.unsafeCast' call
    var bound2 = obj2.$bound;
    return contentEqualsInternal(bound1, bound2);
  }
  return obj1 === obj2;
}
function hashCode(obj) {
  if (obj == null)
    return 0;
  var typeOf = typeof obj;
  switch (typeOf) {
    case 'object':
      var tmp = 'function' === typeof obj.hashCode ? obj.hashCode() : getObjectHashCode(obj);
      break;
    case 'function':
      tmp = isCallableReference(obj) ? getCallableReferenceHashCode(obj) : getObjectHashCode(obj);
      break;
    case 'number':
      tmp = getNumberHashCode(obj);
      break;
    case 'boolean':
      // Inline function 'kotlin.js.unsafeCast' call

      tmp = getBooleanHashCode(obj);
      break;
    case 'string':
      tmp = getStringHashCode(String(obj));
      break;
    case 'bigint':
      // Inline function 'kotlin.js.unsafeCast' call

      tmp = getBigIntHashCode(obj);
      break;
    case 'symbol':
      tmp = getSymbolHashCode(obj);
      break;
    default:
      tmp = function () {
        throw new Error('Unexpected typeof `' + typeOf + '`');
      }();
      break;
  }
  return tmp;
}
function getCallableReferenceHashCode(obj) {
  // Inline function 'kotlin.js.unsafeCast' call
  var hash = obj.$flags;
  hash = imul_0(31, hash) + hashCode(obj.$id) | 0;
  var tmp = imul_0(31, hash);
  var tmp0_elvis_lhs = obj.$arity;
  // Inline function 'kotlin.js.unsafeCast' call
  hash = tmp + (tmp0_elvis_lhs == null ? -1 : tmp0_elvis_lhs) | 0;
  var bound = obj.$bound;
  if (bound != null && isJsArray(bound)) {
    // Inline function 'kotlin.js.unsafeCast' call
    var boundArray = bound;
    hash = imul_0(31, hash) + contentHashCodeInternal(boundArray) | 0;
  }
  return hash;
}
function getBooleanHashCode(value) {
  return value ? 1231 : 1237;
}
function getStringHashCode(str) {
  var hash = 0;
  var length = str.length;
  var inductionVariable = 0;
  var last = length - 1 | 0;
  if (inductionVariable <= last)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      // Inline function 'kotlin.js.asDynamic' call
      var code = str.charCodeAt(i);
      hash = imul_0(hash, 31) + code | 0;
    }
     while (!(i === last));
  return hash;
}
function getBigIntHashCode(value) {
  var shift32 = BigInt(32);
  var shift64 = BigInt(64);
  var mask = BigInt(4.294967295E9);
  var bigintZero = BigInt(0);
  var hashCode = 0;
  var bigNumber = value;
  var endValue = value < bigintZero ? BigInt(-1) : bigintZero;
  while (!(bigNumber === endValue)) {
    // Inline function 'kotlin.js.internal.and' call
    // Inline function 'kotlin.js.jsBitwiseAnd' call
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    // Inline function 'kotlin.js.internal.toNumber' call
    var this_0 = bigNumber & mask;
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    var low = Number(this_0);
    // Inline function 'kotlin.js.internal.shr' call
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    // Inline function 'kotlin.js.internal.and' call
    // Inline function 'kotlin.js.jsBitwiseAnd' call
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    // Inline function 'kotlin.js.internal.toNumber' call
    var this_1 = bigNumber >> shift32 & mask;
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    var high = Number(this_1);
    hashCode = hashCode ^ low ^ high;
    // Inline function 'kotlin.js.internal.shr' call
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    bigNumber = bigNumber >> shift64;
  }
  return hashCode;
}
function getSymbolHashCode(value) {
  var hashCodeMap = symbolIsSharable(value) ? getSymbolMap() : getSymbolWeakMap();
  var cachedHashCode = hashCodeMap.get(value);
  if (cachedHashCode !== VOID)
    return cachedHashCode;
  var hash = calculateRandomHash();
  hashCodeMap.set(value, hash);
  return hash;
}
function symbolIsSharable(symbol) {
  return Symbol.keyFor(symbol) != VOID;
}
function getSymbolMap() {
  if (symbolMap === VOID) {
    symbolMap = new Map();
  }
  return symbolMap;
}
function getSymbolWeakMap() {
  if (symbolWeakMap === VOID) {
    symbolWeakMap = new WeakMap();
  }
  return symbolWeakMap;
}
var symbolMap;
var symbolWeakMap;
function boxIntrinsic(x) {
  // Inline function 'kotlin.error' call
  var message = 'Should be lowered';
  throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$(toString_1(message));
}
function unboxIntrinsic(x) {
  // Inline function 'kotlin.error' call
  var message = 'Should be lowered';
  throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$(toString_1(message));
}
function captureStack(instance, constructorFunction) {
  if (Error.captureStackTrace != null) {
    Error.captureStackTrace(instance, constructorFunction);
  } else {
    // Inline function 'kotlin.js.asDynamic' call
    instance.stack = (new Error()).stack;
  }
}
function protoOf(constructor) {
  return constructor.prototype;
}
function createThis(ctor, box) {
  var self_0 = Object.create(ctor.prototype);
  boxApply(self_0, box);
  return self_0;
}
function boxApply(self_0, box) {
  if (box !== VOID) {
    Object.assign(self_0, box);
  }
}
function createExternalThis(ctor, superExternalCtor, parameters, box) {
  var tmp;
  if (box === VOID) {
    tmp = ctor;
  } else {
    var newCtor = class extends ctor {}
    Object.assign(newCtor.prototype, box);
    newCtor.constructor = ctor;
    tmp = newCtor;
  }
  var selfCtor = tmp;
  return Reflect.construct(superExternalCtor, parameters, selfCtor);
}
function isUndefined(value) {
  return value === VOID;
}
function setupCauseParameter(cause) {
  return {cause: cause};
}
function setPropertiesToThrowableInstance(this_, message, cause) {
  this_.name = Object.getPrototypeOf(this_).constructor.name;
  if (message == null) {
    var tmp;
    if (isUndefined(message)) {
      var tmp1_elvis_lhs = cause == null ? null : cause.toString();
      tmp = tmp1_elvis_lhs == null ? VOID : tmp1_elvis_lhs;
    } else {
      tmp = VOID;
    }
    this_.message = tmp;
  }
}
function THROW_NPE() {
  throw NullPointerException.new_kotlin_NullPointerException_q6jd54_k$();
}
function THROW_CCE() {
  throw ClassCastException.new_kotlin_ClassCastException_zhuhe1_k$();
}
function ensureNotNull(v) {
  var tmp;
  if (v == null) {
    THROW_NPE();
  } else {
    tmp = v;
  }
  return tmp;
}
function jsGenerateInterfaceSymbol() {
  return generateInterfaceSymbolById();
}
function negate_0(_this__u8e3s4) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.unaryMinus' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$2 = -_this__u8e3s4;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$2);
}
function add(_this__u8e3s4, other) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.plus' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 + other;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function subtract(_this__u8e3s4, other) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.minus' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 - other;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function multiply(_this__u8e3s4, other) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.times' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 * other;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function divide(_this__u8e3s4, other) {
  if (other === 0n)
    throw ArithmeticException.new_kotlin_ArithmeticException_y2sjkx_k$('/ by zero');
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.div' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 / other;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function modulo(_this__u8e3s4, other) {
  if (other === 0n)
    throw ArithmeticException.new_kotlin_ArithmeticException_y2sjkx_k$('/ by zero');
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.rem' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return _this__u8e3s4 % other;
}
function shiftLeft(_this__u8e3s4, numBits) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.shl' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 << fromInt_0(sanitizeBitShiftRHS(numBits));
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function sanitizeBitShiftRHS(numBits) {
  return numBits & 63;
}
function shiftRight(_this__u8e3s4, numBits) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.shr' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = _this__u8e3s4 >> fromInt_0(sanitizeBitShiftRHS(numBits));
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function shiftRightUnsigned(_this__u8e3s4, numBits) {
  // Inline function 'kotlin.js.internal.longAsBigInt.wrappingArithmetic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var rhs = fromInt_0(sanitizeBitShiftRHS(numBits));
  // Inline function 'kotlin.js.internal.shr' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$5 = BigInt.asUintN(64, _this__u8e3s4) >> rhs;
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt.asIntN(64, tmp$ret$5);
}
function numberToLong(value) {
  var tmp0_elvis_lhs = !(value == null) && typeof value === 'bigint' ? value : null;
  var tmp;
  if (tmp0_elvis_lhs == null) {
    // Inline function 'kotlin.js.unsafeCast' call
    tmp = fromNumber(value);
  } else {
    tmp = tmp0_elvis_lhs;
  }
  return tmp;
}
function fromNumber(value) {
  var tmp;
  if (isNaN_0(value)) {
    tmp = 0n;
  } else if (value <= -9.223372036854776E18) {
    tmp = -9223372036854775808n;
  } else if (value + 1 >= 9.223372036854776E18) {
    tmp = 9223372036854775807n;
  } else {
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    tmp = BigInt(trunc(value));
  }
  return tmp;
}
function fromInt_0(value) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return BigInt(value);
}
function truncating(_this__u8e3s4, bitSize) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.toNumber' call
  var this_0 = BigInt.asIntN(bitSize, _this__u8e3s4);
  return Number(this_0);
}
function toNumber_0(_this__u8e3s4) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.internal.toNumber' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return Number(_this__u8e3s4);
}
function convertToInt(_this__u8e3s4) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return truncating(_this__u8e3s4, 32);
}
function longFromTwoInts(low, high) {
  return shiftLeft(fromInt_0(high), 32) | fromInt_0(low) & 4294967295n;
}
function lowBits(_this__u8e3s4) {
  return convertToInt(_this__u8e3s4);
}
function highBits(_this__u8e3s4) {
  return convertToInt(shiftRight(_this__u8e3s4, 32));
}
function isLongArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof BigInt64Array;
}
function createMetadata(kind, name, defaultConstructor, associatedObjectKey, associatedObjects, suspendArity) {
  var undef = VOID;
  return {kind: kind, simpleName: name, associatedObjectKey: associatedObjectKey, associatedObjects: associatedObjects, suspendArity: suspendArity, $kClass$: undef, defaultConstructor: defaultConstructor};
}
function initMetadataForClass(ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects) {
  var kind = 'class';
  initMetadataFor(kind, ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects);
}
function initMetadataFor(kind, ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects) {
  if (!(parent == null)) {
    ctor.prototype = Object.create(parent.prototype);
    ctor.prototype.constructor = ctor;
  }
  var metadata = createMetadata(kind, name, defaultConstructor, associatedObjectKey, associatedObjects, suspendArity);
  ctor.$metadata$ = metadata;
  var prototype = ctor.prototype;
  if (!(interfaces == null)) {
    var inductionVariable = 0;
    var last = interfaces.length;
    while (inductionVariable < last) {
      var i = interfaces[inductionVariable];
      inductionVariable = inductionVariable + 1 | 0;
      Object.assign(prototype, i.prototype);
      prototype[i.Symbol] = true;
    }
  }
  if (kind === 'interface') {
    ctor.Symbol = Symbol();
  }
}
function generateInterfaceSymbolById() {
  return '#__interface_' + generateInterfaceId();
}
function generateInterfaceId() {
  if (globalInterfaceId === VOID) {
    globalInterfaceId = 0;
  }
  // Inline function 'kotlin.js.unsafeCast' call
  globalInterfaceId = globalInterfaceId + 1 | 0;
  return globalInterfaceId;
}
var globalInterfaceId;
function initMetadataForObject(ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects) {
  var kind = 'object';
  initMetadataFor(kind, ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects);
}
function initMetadataForInterface(ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects) {
  var kind = 'interface';
  initMetadataFor(kind, ctor, name, defaultConstructor, parent, interfaces, suspendArity, associatedObjectKey, associatedObjects);
}
function initMetadataForLambda(ctor, parent, interfaces, suspendArity) {
  initMetadataForClass(ctor, 'Lambda', VOID, parent, interfaces, suspendArity);
}
function initMetadataForCoroutine(ctor, parent, interfaces, suspendArity) {
  initMetadataForClass(ctor, 'Coroutine', VOID, parent, interfaces, suspendArity);
}
function initMetadataForFunctionReference(ctor, parent, interfaces, suspendArity) {
  initMetadataForClass(ctor, 'FunctionReference', VOID, parent, interfaces, suspendArity);
}
function initMetadataForCompanion(ctor, parent, interfaces, suspendArity) {
  initMetadataForObject(ctor, 'Companion', VOID, parent, interfaces, suspendArity);
}
function numberToInt(a) {
  var tmp;
  if (!(a == null) && typeof a === 'bigint') {
    tmp = convertToInt(a);
  } else {
    tmp = doubleToInt(a);
  }
  return tmp;
}
function doubleToInt(a) {
  var tmp;
  if (a > 2147483647) {
    tmp = 2147483647;
  } else if (a < -2147483648) {
    tmp = -2147483648;
  } else {
    // Inline function 'kotlin.js.jsBitwiseOr' call
    tmp = a | 0;
  }
  return tmp;
}
function numberRangeToNumber(start, endInclusive) {
  return new IntRange(start, endInclusive);
}
function staticInitializationFailureWithClassName(ctor) {
  var tmp1_safe_receiver = ctor == null ? null : ctor.$metadata$;
  staticInitializationFailure(null, tmp1_safe_receiver == null ? null : tmp1_safe_receiver.simpleName);
}
function isArrayish(o) {
  return isJsArray(o) || isView(o);
}
function isJsArray(obj) {
  // Inline function 'kotlin.js.unsafeCast' call
  return Array.isArray(obj);
}
function isCallableReference(value) {
  return typeof value === 'function' && value.$flags != null && value.$arity != null;
}
function isInterface(obj, iface) {
  return obj[iface.Symbol] === true;
}
function isArray(obj) {
  var tmp;
  if (isJsArray(obj)) {
    // Inline function 'kotlin.js.asDynamic' call
    tmp = !obj.$type$;
  } else {
    tmp = false;
  }
  return tmp;
}
function isNumber(a) {
  var tmp;
  if (typeof a === 'number') {
    tmp = true;
  } else {
    tmp = (!(a == null) && typeof a === 'bigint');
  }
  return tmp;
}
function isCharSequence(value) {
  return typeof value === 'string' || isInterface(value, CharSequence);
}
function isBooleanArray(a) {
  return isJsArray(a) && a.$type$ === 'BooleanArray';
}
function isByteArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof Int8Array;
}
function isShortArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof Int16Array;
}
function isCharArray(a) {
  var tmp;
  // Inline function 'kotlin.js.jsInstanceOf' call
  if (a instanceof Uint16Array) {
    tmp = a.$type$ === 'CharArray';
  } else {
    tmp = false;
  }
  return tmp;
}
function isIntArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof Int32Array;
}
function isFloatArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof Float32Array;
}
function isDoubleArray(a) {
  // Inline function 'kotlin.js.jsInstanceOf' call
  return a instanceof Float64Array;
}
var VOID;
function copyOf(_this__u8e3s4, newSize) {
  // Inline function 'kotlin.require' call
  if (!(newSize >= 0)) {
    var message = 'Invalid new array size: ' + newSize + '.';
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
  var size = _this__u8e3s4.length;
  var tmp;
  if (newSize < 16 || size < 16) {
    tmp = fillFrom(_this__u8e3s4, new Int32Array(newSize));
  } else if (newSize > size) {
    // Inline function 'kotlin.also' call
    var this_0 = new Int32Array(newSize);
    // Inline function 'kotlin.js.asDynamic' call
    this_0.set(_this__u8e3s4);
    tmp = this_0;
  } else {
    // Inline function 'kotlin.js.asDynamic' call
    tmp = _this__u8e3s4.slice(0, newSize);
  }
  return tmp;
}
function copyOf_0(_this__u8e3s4, newSize) {
  // Inline function 'kotlin.require' call
  if (!(newSize >= 0)) {
    var message = 'Invalid new array size: ' + newSize + '.';
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
  return arrayCopyResize(_this__u8e3s4, newSize, null);
}
function asList(_this__u8e3s4) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return ArrayList.new_kotlin_collections_ArrayList_qfbsh5_k$(_this__u8e3s4);
}
function contentEquals(_this__u8e3s4, other) {
  return contentEqualsInternal(_this__u8e3s4, other);
}
function contentHashCode(_this__u8e3s4) {
  return contentHashCodeInternal(_this__u8e3s4);
}
function contentToString(_this__u8e3s4) {
  var tmp1_elvis_lhs = _this__u8e3s4 == null ? null : joinToString(_this__u8e3s4, ', ', '[', ']');
  return tmp1_elvis_lhs == null ? 'null' : tmp1_elvis_lhs;
}
function isWhitespaceImpl(code) {
  return (9 <= code ? code <= 13 : false) || (28 <= code ? code <= 32 : false) || code === 160 || (code > 4096 && (code === 5760 || (8192 <= code ? code <= 8202 : false) || code === 8232 || code === 8233 || code === 8239 || code === 8287 || code === 12288));
}
function isFinite(_this__u8e3s4) {
  return Number.isFinite(_this__u8e3s4);
}
function takeHighestOneBit(_this__u8e3s4) {
  var tmp;
  if (_this__u8e3s4 === 0) {
    tmp = 0;
  } else {
    // Inline function 'kotlin.countLeadingZeroBits' call
    tmp = 1 << (31 - clz32(_this__u8e3s4) | 0);
  }
  return tmp;
}
function isNaN_0(_this__u8e3s4) {
  return Number.isNaN(_this__u8e3s4);
}
function isFinite_0(_this__u8e3s4) {
  return Number.isFinite(_this__u8e3s4);
}
var Unit$instance;
function copyToArray(collection) {
  var tmp;
  // Inline function 'kotlin.js.asDynamic' call
  if (collection.toArray !== undefined) {
    // Inline function 'kotlin.js.asDynamic' call
    // Inline function 'kotlin.js.unsafeCast' call
    tmp = collection.toArray();
  } else {
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    tmp = collectionToArray(collection);
  }
  return tmp;
}
function checkIndexOverflow(index) {
  if (index < 0) {
    throwIndexOverflow();
  }
  return index;
}
function collectionToArray(collection) {
  return collectionToArrayCommonImpl(collection);
}
function mapOf(pair) {
  return hashMapOf([pair]);
}
function setOf(element) {
  return hashSetOf([element]);
}
function mapCapacity(expectedSize) {
  return expectedSize;
}
function listOf(element) {
  // Inline function 'kotlin.arrayOf' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  var tmp$ret$0 = [element];
  return ArrayList.new_kotlin_collections_ArrayList_qfbsh5_k$(tmp$ret$0);
}
function arrayOfUninitializedElements(capacity) {
  // Inline function 'kotlin.require' call
  if (!(capacity >= 0)) {
    var message = 'capacity must be non-negative.';
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
  // Inline function 'kotlin.arrayOfNulls' call
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return Array(capacity);
}
function resetRange(_this__u8e3s4, fromIndex, toIndex) {
  // Inline function 'kotlin.js.nativeFill' call
  // Inline function 'kotlin.js.asDynamic' call
  _this__u8e3s4.fill(null, fromIndex, toIndex);
}
function copyOfUninitializedElements(_this__u8e3s4, newSize) {
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return copyOf_0(_this__u8e3s4, newSize);
}
var ArrayList$Companion$instance;
function ArrayList$Companion$getInstance() {
  ArrayList$static_init();
  return ArrayList$Companion$instance;
}
var ArrayList$static_init_state;
function ArrayList$static_init() {
  var state = ArrayList$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(ArrayList);
  }
  ArrayList$static_init_state = 0;
  try {
    if (ArrayList$Companion$instance === VOID)
      new ArrayList$Companion();
  } catch ($p) {
    var reason = $p;
    ArrayList$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function ArrayList$rangeCheck($this, index) {
  // Inline function 'kotlin.apply' call
  AbstractList$Companion$instance.checkElementIndex_s0yg86_k$(index, $this.get_size_woubt6_k$());
  return index;
}
function ArrayList$insertionRangeCheck($this, index) {
  // Inline function 'kotlin.apply' call
  AbstractList$Companion$instance.checkPositionIndex_w4k0on_k$(index, $this.get_size_woubt6_k$());
  return index;
}
function HashMap$init_kotlin_collections_HashMap(_this__u8e3s4) {
  _this__u8e3s4.entriesView_1 = null;
}
function HashSet$init_kotlin_collections_HashSet(_this__u8e3s4) {
}
var InternalHashMap$Companion$instance;
function InternalHashMap$Companion$computeHashSize($this, capacity) {
  return takeHighestOneBit(imul_0(coerceAtLeast(capacity, 1), 3));
}
function InternalHashMap$Companion$computeShift($this, hashSize) {
  // Inline function 'kotlin.countLeadingZeroBits' call
  return clz32(hashSize) + 1 | 0;
}
function InternalHashMap$EntryRef$checkForComodification($this) {
  if (!($this.map_1.modCount_1 === $this.expectedModCount_1))
    throw ConcurrentModificationException.new_kotlin_ConcurrentModificationException_snpq2y_k$('The backing map has been modified after this entry was obtained.');
}
function InternalHashMap$_get_capacity__buo70k($this) {
  return $this.keysArray_1.length;
}
function InternalHashMap$_get_hashSize__jh291t($this) {
  return $this.hashArray_1.length;
}
function InternalHashMap$registerModification($this) {
  $this.modCount_1 = $this.modCount_1 + 1 | 0;
}
function InternalHashMap$ensureExtraCapacity($this, n) {
  if (InternalHashMap$shouldCompact($this, n)) {
    InternalHashMap$compact($this, true);
  } else {
    InternalHashMap$ensureCapacity($this, $this.length_1 + n | 0);
  }
}
function InternalHashMap$shouldCompact($this, extraCapacity) {
  var spareCapacity = InternalHashMap$_get_capacity__buo70k($this) - $this.length_1 | 0;
  var gaps = $this.length_1 - $this.get_size_woubt6_k$() | 0;
  return spareCapacity < extraCapacity && (gaps + spareCapacity | 0) >= extraCapacity && gaps >= (InternalHashMap$_get_capacity__buo70k($this) / 4 | 0);
}
function InternalHashMap$ensureCapacity($this, minCapacity) {
  if (minCapacity < 0)
    throw RuntimeException.new_kotlin_RuntimeException_xu1s8h_k$('too many elements');
  if (minCapacity > InternalHashMap$_get_capacity__buo70k($this)) {
    var newSize = AbstractList$Companion$instance.newCapacity_k5ozfy_k$(InternalHashMap$_get_capacity__buo70k($this), minCapacity);
    $this.keysArray_1 = copyOfUninitializedElements($this.keysArray_1, newSize);
    var tmp0_safe_receiver = $this.valuesArray_1;
    $this.valuesArray_1 = tmp0_safe_receiver == null ? null : copyOfUninitializedElements(tmp0_safe_receiver, newSize);
    $this.presenceArray_1 = copyOf($this.presenceArray_1, newSize);
    var newHashSize = InternalHashMap$Companion$computeHashSize(InternalHashMap$Companion$instance, newSize);
    if (newHashSize > InternalHashMap$_get_hashSize__jh291t($this)) {
      InternalHashMap$rehash($this, newHashSize);
    }
  }
}
function InternalHashMap$allocateValuesArray($this) {
  var curValuesArray = $this.valuesArray_1;
  if (!(curValuesArray == null))
    return curValuesArray;
  var newValuesArray = arrayOfUninitializedElements(InternalHashMap$_get_capacity__buo70k($this));
  $this.valuesArray_1 = newValuesArray;
  return newValuesArray;
}
function InternalHashMap$hash($this, key) {
  return key == null ? 0 : imul_0(hashCode(key), -1640531527) >>> $this.hashShift_1 | 0;
}
function InternalHashMap$compact($this, updateHashArray) {
  var i = 0;
  var j = 0;
  var valuesArray = $this.valuesArray_1;
  while (i < $this.length_1) {
    var hash = $this.presenceArray_1[i];
    if (hash >= 0) {
      $this.keysArray_1[j] = $this.keysArray_1[i];
      if (!(valuesArray == null)) {
        valuesArray[j] = valuesArray[i];
      }
      if (updateHashArray) {
        $this.presenceArray_1[j] = hash;
        $this.hashArray_1[hash] = j + 1 | 0;
      }
      j = j + 1 | 0;
    }
    i = i + 1 | 0;
  }
  resetRange($this.keysArray_1, j, $this.length_1);
  if (valuesArray == null)
    null;
  else {
    resetRange(valuesArray, j, $this.length_1);
  }
  $this.length_1 = j;
}
function InternalHashMap$rehash($this, newHashSize) {
  InternalHashMap$registerModification($this);
  if ($this.length_1 > $this._size_1) {
    InternalHashMap$compact($this, false);
  }
  $this.hashArray_1 = new Int32Array(newHashSize);
  $this.hashShift_1 = InternalHashMap$Companion$computeShift(InternalHashMap$Companion$instance, newHashSize);
  var i = 0;
  while (i < $this.length_1) {
    var _unary__edvuaz = i;
    i = _unary__edvuaz + 1 | 0;
    if (!InternalHashMap$putRehash($this, _unary__edvuaz)) {
      throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('This cannot happen with fixed magic multiplier and grow-only hash array. Have object hashCodes changed?');
    }
  }
}
function InternalHashMap$putRehash($this, i) {
  var hash = InternalHashMap$hash($this, $this.keysArray_1[i]);
  var probesLeft = $this.maxProbeDistance_1;
  while (true) {
    var index = $this.hashArray_1[hash];
    if (index === 0) {
      $this.hashArray_1[hash] = i + 1 | 0;
      $this.presenceArray_1[i] = hash;
      return true;
    }
    probesLeft = probesLeft - 1 | 0;
    if (probesLeft < 0)
      return false;
    var _unary__edvuaz = hash;
    hash = _unary__edvuaz - 1 | 0;
    if (_unary__edvuaz === 0)
      hash = InternalHashMap$_get_hashSize__jh291t($this) - 1 | 0;
  }
}
function InternalHashMap$findKey($this, key) {
  var hash = InternalHashMap$hash($this, key);
  var probesLeft = $this.maxProbeDistance_1;
  while (true) {
    var index = $this.hashArray_1[hash];
    if (index === 0)
      return -1;
    if (equals($this.keysArray_1[index - 1 | 0], key))
      return index - 1 | 0;
    probesLeft = probesLeft - 1 | 0;
    if (probesLeft < 0)
      return -1;
    var _unary__edvuaz = hash;
    hash = _unary__edvuaz - 1 | 0;
    if (_unary__edvuaz === 0)
      hash = InternalHashMap$_get_hashSize__jh291t($this) - 1 | 0;
  }
}
function InternalHashMap$findValue($this, value) {
  var i = $this.length_1;
  $l$loop: while (true) {
    i = i - 1 | 0;
    if (!(i >= 0)) {
      break $l$loop;
    }
    if ($this.presenceArray_1[i] >= 0 && equals(ensureNotNull($this.valuesArray_1)[i], value))
      return i;
  }
  return -1;
}
function InternalHashMap$addKey($this, key) {
  $this.checkIsMutable_h5js84_k$();
  retry: while (true) {
    var hash = InternalHashMap$hash($this, key);
    var tentativeMaxProbeDistance = coerceAtMost(imul_0($this.maxProbeDistance_1, 2), InternalHashMap$_get_hashSize__jh291t($this) / 2 | 0);
    var probeDistance = 0;
    while (true) {
      var index = $this.hashArray_1[hash];
      if (index === 0) {
        if ($this.length_1 >= InternalHashMap$_get_capacity__buo70k($this)) {
          InternalHashMap$ensureExtraCapacity($this, 1);
          continue retry;
        }
        var _unary__edvuaz = $this.length_1;
        $this.length_1 = _unary__edvuaz + 1 | 0;
        var putIndex = _unary__edvuaz;
        $this.keysArray_1[putIndex] = key;
        $this.presenceArray_1[putIndex] = hash;
        $this.hashArray_1[hash] = putIndex + 1 | 0;
        $this._size_1 = $this._size_1 + 1 | 0;
        InternalHashMap$registerModification($this);
        if (probeDistance > $this.maxProbeDistance_1)
          $this.maxProbeDistance_1 = probeDistance;
        return putIndex;
      }
      if (equals($this.keysArray_1[index - 1 | 0], key)) {
        return -index | 0;
      }
      probeDistance = probeDistance + 1 | 0;
      if (probeDistance > tentativeMaxProbeDistance) {
        InternalHashMap$rehash($this, imul_0(InternalHashMap$_get_hashSize__jh291t($this), 2));
        continue retry;
      }
      var _unary__edvuaz_0 = hash;
      hash = _unary__edvuaz_0 - 1 | 0;
      if (_unary__edvuaz_0 === 0)
        hash = InternalHashMap$_get_hashSize__jh291t($this) - 1 | 0;
    }
  }
}
function InternalHashMap$contentEquals($this, other) {
  return $this._size_1 === other.get_size_woubt6_k$() && $this.containsAllEntries_5fw10l_k$(other.get_entries_p20ztl_k$());
}
function InternalHashMap$putEntry($this, entry) {
  var index = InternalHashMap$addKey($this, entry.get_key_18j28a_k$());
  var valuesArray = InternalHashMap$allocateValuesArray($this);
  if (index >= 0) {
    valuesArray[index] = entry.get_value_j01efc_k$();
    return true;
  }
  var oldValue = valuesArray[(-index | 0) - 1 | 0];
  if (!equals(entry.get_value_j01efc_k$(), oldValue)) {
    valuesArray[(-index | 0) - 1 | 0] = entry.get_value_j01efc_k$();
    return true;
  }
  return false;
}
function InternalHashMap$putAllEntries($this, from) {
  if (from.isEmpty_y1axqb_k$())
    return false;
  InternalHashMap$ensureExtraCapacity($this, from.get_size_woubt6_k$());
  var it = from.iterator_jk1svi_k$();
  var updated = false;
  while (it.hasNext_bitz1p_k$()) {
    if (InternalHashMap$putEntry($this, it.next_20eer_k$()))
      updated = true;
  }
  return updated;
}
function LinkedHashMap$init_kotlin_collections_LinkedHashMap(_this__u8e3s4) {
}
function LinkedHashSet$init_kotlin_collections_LinkedHashSet(_this__u8e3s4) {
}
function NoWhenBranchMatchedException$init_kotlin_NoWhenBranchMatchedException(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_3);
}
function AssertionError$init_kotlin_AssertionError(_this__u8e3s4) {
  captureStack(_this__u8e3s4, _this__u8e3s4.$throwableCtor_2);
}
function throwNoWhenBranchMatchedException(subject) {
  var tmp0_elvis_lhs = getKClassFromExpression(subject).get_simpleName_r6f8py_k$();
  throw NoWhenBranchMatchedException.new_kotlin_NoWhenBranchMatchedException_j2u9j4_k$('No branch matched for subject: ' + toString_1(tmp0_elvis_lhs == null ? subject : tmp0_elvis_lhs));
}
function fillFrom(src, dst) {
  var srcLen = src.length;
  var dstLen = dst.length;
  var index = 0;
  // Inline function 'kotlin.js.unsafeCast' call
  var arr = dst;
  while (index < srcLen && index < dstLen) {
    var tmp = index;
    var _unary__edvuaz = index;
    index = _unary__edvuaz + 1 | 0;
    arr[tmp] = src[_unary__edvuaz];
  }
  return dst;
}
function arrayCopyResize(source, newSize, defaultValue) {
  // Inline function 'kotlin.js.unsafeCast' call
  var result = source.slice(0, newSize);
  // Inline function 'kotlin.copyArrayType' call
  if (source.$type$ !== undefined) {
    result.$type$ = source.$type$;
  }
  var index = source.length;
  if (newSize > index) {
    // Inline function 'kotlin.js.asDynamic' call
    result.length = newSize;
    while (index < newSize) {
      var _unary__edvuaz = index;
      index = _unary__edvuaz + 1 | 0;
      result[_unary__edvuaz] = defaultValue;
    }
  }
  return result;
}
function abs(n) {
  return n < 0 ? -n | 0 : n;
}
function roundToLong(_this__u8e3s4) {
  var tmp;
  if (isNaN_0(_this__u8e3s4)) {
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Cannot round NaN value.');
  } else if (_this__u8e3s4 > toNumber_0(9223372036854775807n)) {
    tmp = 9223372036854775807n;
  } else if (_this__u8e3s4 < toNumber_0(-9223372036854775808n)) {
    tmp = -9223372036854775808n;
  } else {
    tmp = numberToLong(Math.round(_this__u8e3s4));
  }
  return tmp;
}
function get_defaultRandom() {
  _init_properties_PlatformRandom_kt__6kjv62();
  return defaultRandom;
}
var defaultRandom;
var INV_2_26;
var INV_2_53;
var properties_initialized_PlatformRandom_kt_uibhw8;
function _init_properties_PlatformRandom_kt__6kjv62() {
  var state = properties_initialized_PlatformRandom_kt_uibhw8;
  if (!state)
    return Unit$instance;
  if (state === 2)
    staticInitializationFailureWithClassName();
  properties_initialized_PlatformRandom_kt_uibhw8 = 0;
  try {
    // Inline function 'kotlin.js.unsafeCast' call
    var tmp$ret$0 = Math.random() * Math.pow(2, 32) | 0;
    defaultRandom = Random_0(tmp$ret$0);
    // Inline function 'kotlin.math.pow' call
    INV_2_26 = Math.pow(2.0, -26);
    // Inline function 'kotlin.math.pow' call
    INV_2_53 = Math.pow(2.0, -53);
  } catch ($p) {
    var reason = $p;
    properties_initialized_PlatformRandom_kt_uibhw8 = 2;
    staticInitializationFailure(reason);
  }
}
var NothingKClassImpl$instance;
function NothingKClassImpl$getInstance() {
  if (NothingKClassImpl$instance === VOID)
    new NothingKClassImpl();
  return NothingKClassImpl$instance;
}
function get_functionClasses() {
  _init_properties_primitives_kt__3fums4();
  return functionClasses;
}
var functionClasses;
var PrimitiveClasses$instance;
function PrimitiveClasses$getInstance() {
  if (PrimitiveClasses$instance === VOID)
    new PrimitiveClasses();
  return PrimitiveClasses$instance;
}
function PrimitiveClasses$PrimitiveClasses$anyClass$lambda(it) {
  return !(it == null);
}
function PrimitiveClasses$PrimitiveClasses$numberClass$lambda(it) {
  return isNumber(it);
}
function PrimitiveClasses$PrimitiveClasses$booleanClass$lambda(it) {
  return !(it == null) && typeof it === 'boolean';
}
function PrimitiveClasses$PrimitiveClasses$byteClass$lambda(it) {
  return !(it == null) && typeof it === 'number';
}
function PrimitiveClasses$PrimitiveClasses$shortClass$lambda(it) {
  return !(it == null) && typeof it === 'number';
}
function PrimitiveClasses$PrimitiveClasses$intClass$lambda(it) {
  return !(it == null) && typeof it === 'number';
}
function PrimitiveClasses$PrimitiveClasses$longClass$lambda(it) {
  return !(it == null) && typeof it === 'bigint';
}
function PrimitiveClasses$PrimitiveClasses$floatClass$lambda(it) {
  return !(it == null) && typeof it === 'number';
}
function PrimitiveClasses$PrimitiveClasses$doubleClass$lambda(it) {
  return !(it == null) && typeof it === 'number';
}
function PrimitiveClasses$PrimitiveClasses$arrayClass$lambda(it) {
  return !(it == null) && isArray(it);
}
function PrimitiveClasses$PrimitiveClasses$stringClass$lambda(it) {
  return !(it == null) && typeof it === 'string';
}
function PrimitiveClasses$PrimitiveClasses$throwableClass$lambda(it) {
  return it instanceof Error;
}
function PrimitiveClasses$PrimitiveClasses$booleanArrayClass$lambda(it) {
  return !(it == null) && isBooleanArray(it);
}
function PrimitiveClasses$PrimitiveClasses$charArrayClass$lambda(it) {
  return !(it == null) && isCharArray(it);
}
function PrimitiveClasses$PrimitiveClasses$byteArrayClass$lambda(it) {
  return !(it == null) && isByteArray(it);
}
function PrimitiveClasses$PrimitiveClasses$shortArrayClass$lambda(it) {
  return !(it == null) && isShortArray(it);
}
function PrimitiveClasses$PrimitiveClasses$intArrayClass$lambda(it) {
  return !(it == null) && isIntArray(it);
}
function PrimitiveClasses$PrimitiveClasses$bigintClass$lambda(it) {
  return typeof it === 'bigint';
}
function PrimitiveClasses$PrimitiveClasses$longArrayClass$lambda(it) {
  return !(it == null) && isLongArray(it);
}
function PrimitiveClasses$PrimitiveClasses$floatArrayClass$lambda(it) {
  return !(it == null) && isFloatArray(it);
}
function PrimitiveClasses$PrimitiveClasses$doubleArrayClass$lambda(it) {
  return !(it == null) && isDoubleArray(it);
}
function PrimitiveClasses$PrimitiveClasses$functionClass$lambda($arity) {
  return (it) => {
    var tmp;
    if (typeof it === 'function') {
      // Inline function 'kotlin.js.asDynamic' call
      tmp = it.length === $arity;
    } else {
      tmp = false;
    }
    return tmp;
  };
}
var properties_initialized_primitives_kt_jle18u;
function _init_properties_primitives_kt__3fums4() {
  var state = properties_initialized_primitives_kt_jle18u;
  if (!state)
    return Unit$instance;
  if (state === 2)
    staticInitializationFailureWithClassName();
  properties_initialized_primitives_kt_jle18u = 0;
  try {
    // Inline function 'kotlin.arrayOfNulls' call
    functionClasses = Array(0);
  } catch ($p) {
    var reason = $p;
    properties_initialized_primitives_kt_jle18u = 2;
    staticInitializationFailure(reason);
  }
}
function getKClass(jClass) {
  if (jClass === String) {
    // Inline function 'kotlin.js.unsafeCast' call
    // Inline function 'kotlin.js.asDynamic' call
    return PrimitiveClasses$getInstance().stringClass;
  }
  // Inline function 'kotlin.js.asDynamic' call
  var metadata = jClass.$metadata$;
  var tmp;
  if (metadata != null) {
    var tmp_0;
    if (metadata.$kClass$ == null) {
      var kClass = new SimpleKClassImpl(jClass);
      metadata.$kClass$ = kClass;
      tmp_0 = kClass;
    } else {
      tmp_0 = metadata.$kClass$;
    }
    tmp = tmp_0;
  } else {
    tmp = new SimpleKClassImpl(jClass);
  }
  return tmp;
}
function getKClassFromExpression(e) {
  switch (typeof e) {
    case 'string':
      var tmp = PrimitiveClasses$getInstance().stringClass;
      break;
    case 'number':
      var tmp_0;
      // Inline function 'kotlin.js.jsBitwiseOr' call

      // Inline function 'kotlin.js.asDynamic' call

      if ((e | 0) === e) {
        tmp_0 = PrimitiveClasses$getInstance().intClass;
      } else {
        tmp_0 = PrimitiveClasses$getInstance().doubleClass;
      }

      tmp = tmp_0;
      break;
    case 'bigint':
      tmp = true && BigInt.asIntN(64, e) === e ? PrimitiveClasses$getInstance().longClass : PrimitiveClasses$getInstance().bigIntClass;
      break;
    case 'boolean':
      tmp = PrimitiveClasses$getInstance().booleanClass;
      break;
    case 'function':
      // Inline function 'kotlin.js.asDynamic' call

      tmp = PrimitiveClasses$getInstance().functionClass(e.length);
      break;
    default:
      var tmp_1;
      if (isBooleanArray(e)) {
        tmp_1 = PrimitiveClasses$getInstance().booleanArrayClass;
      } else {
        if (isCharArray(e)) {
          tmp_1 = PrimitiveClasses$getInstance().charArrayClass;
        } else {
          if (isByteArray(e)) {
            tmp_1 = PrimitiveClasses$getInstance().byteArrayClass;
          } else {
            if (isShortArray(e)) {
              tmp_1 = PrimitiveClasses$getInstance().shortArrayClass;
            } else {
              if (isIntArray(e)) {
                tmp_1 = PrimitiveClasses$getInstance().intArrayClass;
              } else {
                if (isLongArray(e)) {
                  tmp_1 = PrimitiveClasses$getInstance().get_longArrayClass_v379a4_k$();
                } else {
                  if (isFloatArray(e)) {
                    tmp_1 = PrimitiveClasses$getInstance().floatArrayClass;
                  } else {
                    if (isDoubleArray(e)) {
                      tmp_1 = PrimitiveClasses$getInstance().doubleArrayClass;
                    } else {
                      if (isInterface(e, KClass)) {
                        tmp_1 = getKClass(KClass);
                      } else {
                        if (isArray(e)) {
                          tmp_1 = PrimitiveClasses$getInstance().arrayClass;
                        } else {
                          var constructor = Object.getPrototypeOf(e).constructor;
                          var tmp_2;
                          if (constructor === Object) {
                            tmp_2 = PrimitiveClasses$getInstance().anyClass;
                          } else if (constructor === Error) {
                            tmp_2 = PrimitiveClasses$getInstance().throwableClass;
                          } else {
                            var jsClass = constructor;
                            tmp_2 = getKClass(jsClass);
                          }
                          tmp_1 = tmp_2;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }

      tmp = tmp_1;
      break;
  }
  // Inline function 'kotlin.js.unsafeCast' call
  // Inline function 'kotlin.js.asDynamic' call
  return tmp;
}
function uppercaseChar(_this__u8e3s4) {
  // Inline function 'kotlin.text.uppercase' call
  // Inline function 'kotlin.js.asDynamic' call
  // Inline function 'kotlin.js.unsafeCast' call
  var uppercase = toString(_this__u8e3s4).toUpperCase();
  return uppercase.length > 1 ? _this__u8e3s4 : charCodeAt(uppercase, 0);
}
function toString_2(_this__u8e3s4, radix) {
  // Inline function 'kotlin.js.asDynamic' call
  return _this__u8e3s4.toString(checkRadix(radix));
}
function checkRadix(radix) {
  if (!(2 <= radix ? radix <= 36 : false)) {
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('radix ' + radix + ' was not in valid range 2..36');
  }
  return radix;
}
var STRING_CASE_INSENSITIVE_ORDER;
function substring(_this__u8e3s4, startIndex) {
  _init_properties_stringJs_kt__bg7zye();
  // Inline function 'kotlin.js.asDynamic' call
  return _this__u8e3s4.substring(startIndex);
}
function substring_0(_this__u8e3s4, startIndex, endIndex) {
  _init_properties_stringJs_kt__bg7zye();
  // Inline function 'kotlin.js.asDynamic' call
  return _this__u8e3s4.substring(startIndex, endIndex);
}
function compareTo_1(_this__u8e3s4, other, ignoreCase) {
  ignoreCase = ignoreCase === VOID ? false : ignoreCase;
  _init_properties_stringJs_kt__bg7zye();
  if (ignoreCase) {
    var n1 = _this__u8e3s4.length;
    var n2 = other.length;
    // Inline function 'kotlin.comparisons.minOf' call
    var min = Math.min(n1, n2);
    if (min === 0)
      return n1 - n2 | 0;
    var inductionVariable = 0;
    if (inductionVariable < min)
      do {
        var index = inductionVariable;
        inductionVariable = inductionVariable + 1 | 0;
        var thisChar = charCodeAt(_this__u8e3s4, index);
        var otherChar = charCodeAt(other, index);
        if (!(thisChar === otherChar)) {
          thisChar = uppercaseChar(thisChar);
          otherChar = uppercaseChar(otherChar);
          if (!(thisChar === otherChar)) {
            // Inline function 'kotlin.text.lowercaseChar' call
            // Inline function 'kotlin.text.lowercase' call
            var this_0 = thisChar;
            // Inline function 'kotlin.js.asDynamic' call
            // Inline function 'kotlin.js.unsafeCast' call
            var tmp$ret$2 = toString(this_0).toLowerCase();
            thisChar = charCodeAt(tmp$ret$2, 0);
            // Inline function 'kotlin.text.lowercaseChar' call
            // Inline function 'kotlin.text.lowercase' call
            var this_1 = otherChar;
            // Inline function 'kotlin.js.asDynamic' call
            // Inline function 'kotlin.js.unsafeCast' call
            var tmp$ret$6 = toString(this_1).toLowerCase();
            otherChar = charCodeAt(tmp$ret$6, 0);
            if (!(thisChar === otherChar)) {
              return Char$compareTo_impl_dm7mnv(thisChar, otherChar);
            }
          }
        }
      }
       while (inductionVariable < min);
    return n1 - n2 | 0;
  } else {
    return compareTo_0(_this__u8e3s4, other);
  }
}
function STRING_CASE_INSENSITIVE_ORDER$lambda(a, b) {
  _init_properties_stringJs_kt__bg7zye();
  return compareTo_1(a, b, true);
}
var properties_initialized_stringJs_kt_nta8o4;
function _init_properties_stringJs_kt__bg7zye() {
  var state = properties_initialized_stringJs_kt_nta8o4;
  if (!state)
    return Unit$instance;
  if (state === 2)
    staticInitializationFailureWithClassName();
  properties_initialized_stringJs_kt_nta8o4 = 0;
  try {
    var tmp = STRING_CASE_INSENSITIVE_ORDER$lambda;
    STRING_CASE_INSENSITIVE_ORDER = new sam$kotlin_Comparator$0(tmp);
  } catch ($p) {
    var reason = $p;
    properties_initialized_stringJs_kt_nta8o4 = 2;
    staticInitializationFailure(reason);
  }
}
var DurationUnit$static_init_state;
function DurationUnit$static_init() {
  var state = DurationUnit$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(DurationUnit);
  }
  DurationUnit$static_init_state = 0;
  try {
    DurationUnit$NANOSECONDS$instance = new DurationUnit('NANOSECONDS', 0, 1.0);
    DurationUnit$MICROSECONDS$instance = new DurationUnit('MICROSECONDS', 1, 1000.0);
    DurationUnit$MILLISECONDS$instance = new DurationUnit('MILLISECONDS', 2, 1000000.0);
    DurationUnit$SECONDS$instance = new DurationUnit('SECONDS', 3, 1.0E9);
    DurationUnit$MINUTES$instance = new DurationUnit('MINUTES', 4, 6.0E10);
    DurationUnit$HOURS$instance = new DurationUnit('HOURS', 5, 3.6E12);
    DurationUnit$DAYS$instance = new DurationUnit('DAYS', 6, 8.64E13);
  } catch ($p) {
    var reason = $p;
    DurationUnit$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var DurationUnit$NANOSECONDS$instance;
var DurationUnit$MICROSECONDS$instance;
var DurationUnit$MILLISECONDS$instance;
var DurationUnit$SECONDS$instance;
var DurationUnit$MINUTES$instance;
var DurationUnit$HOURS$instance;
var DurationUnit$DAYS$instance;
function DurationUnit$NANOSECONDS$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$NANOSECONDS$instance;
}
function DurationUnit$MILLISECONDS$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$MILLISECONDS$instance;
}
function DurationUnit$SECONDS$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$SECONDS$instance;
}
function DurationUnit$MINUTES$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$MINUTES$instance;
}
function DurationUnit$HOURS$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$HOURS$instance;
}
function DurationUnit$DAYS$getInstance() {
  DurationUnit$static_init();
  return DurationUnit$DAYS$instance;
}
function convertDurationUnit(value, sourceUnit, targetUnit) {
  var sourceCompareTarget = compareTo_0(sourceUnit.scale_1, targetUnit.scale_1);
  return sourceCompareTarget > 0 ? value * (sourceUnit.scale_1 / targetUnit.scale_1) : sourceCompareTarget < 0 ? value / (targetUnit.scale_1 / sourceUnit.scale_1) : value;
}
function convertDurationUnit_0(value, sourceUnit, targetUnit) {
  var sourceCompareTarget = compareTo_0(sourceUnit.scale_1, targetUnit.scale_1);
  var tmp;
  if (sourceCompareTarget > 0) {
    var scale = numberToLong(sourceUnit.scale_1 / targetUnit.scale_1);
    var result = multiply(value, scale);
    tmp = divide(result, scale) === value ? result : value > 0n ? 9223372036854775807n : -9223372036854775808n;
  } else if (sourceCompareTarget < 0) {
    tmp = divide(value, numberToLong(targetUnit.scale_1 / sourceUnit.scale_1));
  } else {
    tmp = value;
  }
  return tmp;
}
function systemClockNow() {
  return Instant$Companion$getInstance().fromEpochMilliseconds_ksuokv_k$(numberToLong((new Date()).getTime()));
}
var MonotonicTimeSource$instance;
function MonotonicTimeSource$getInstance() {
  if (MonotonicTimeSource$instance === VOID)
    new MonotonicTimeSource();
  return MonotonicTimeSource$instance;
}
function PerformanceTimeSource$read($this) {
  return $this.performance_1.now();
}
var DateNowTimeSource$instance;
function DateNowTimeSource$read($this) {
  return Date.now();
}
function AbstractCollection$AbstractCollection$toString$lambda(this$0) {
  return (it) => it === this$0 ? '(this Collection)' : toString_0(it);
}
var AbstractList$Companion$instance;
var AbstractMap$Companion$instance;
function AbstractMap$toString($this, entry) {
  return AbstractMap$toString_0($this, entry.get_key_18j28a_k$()) + '=' + AbstractMap$toString_0($this, entry.get_value_j01efc_k$());
}
function AbstractMap$toString_0($this, o) {
  return o === $this ? '(this Map)' : toString_0(o);
}
function AbstractMap$implFindEntry($this, key) {
  var tmp0 = $this.get_entries_p20ztl_k$();
  var tmp$ret$0;
  $l$block: {
    // Inline function 'kotlin.collections.firstOrNull' call
    var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      if (equals(element.get_key_18j28a_k$(), key)) {
        tmp$ret$0 = element;
        break $l$block;
      }
    }
    tmp$ret$0 = null;
  }
  return tmp$ret$0;
}
function AbstractMap$AbstractMap$toString$lambda(this$0) {
  return (it) => AbstractMap$toString(this$0, it);
}
var AbstractSet$Companion$instance;
function get_lastIndex(_this__u8e3s4) {
  return _this__u8e3s4.get_size_woubt6_k$() - 1 | 0;
}
function throwIndexOverflow() {
  throw ArithmeticException.new_kotlin_ArithmeticException_y2sjkx_k$('Index overflow has happened.');
}
function collectionToArrayCommonImpl(collection) {
  if (collection.isEmpty_y1axqb_k$()) {
    // Inline function 'kotlin.emptyArray' call
    return [];
  }
  // Inline function 'kotlin.arrayOfNulls' call
  var size = collection.get_size_woubt6_k$();
  var destination = Array(size);
  var iterator = collection.iterator_jk1svi_k$();
  var index = 0;
  while (iterator.hasNext_bitz1p_k$()) {
    var _unary__edvuaz = index;
    index = _unary__edvuaz + 1 | 0;
    destination[_unary__edvuaz] = iterator.next_20eer_k$();
  }
  return destination;
}
function emptyList() {
  return EmptyList$instance;
}
function get_indices(_this__u8e3s4) {
  return numberRangeToNumber(0, _this__u8e3s4.get_size_woubt6_k$() - 1 | 0);
}
function shuffled(_this__u8e3s4, random) {
  // Inline function 'kotlin.apply' call
  var this_0 = toMutableList(_this__u8e3s4);
  shuffle(this_0, random);
  return this_0;
}
var EmptyIterator$instance;
var EmptyList$instance;
function optimizeReadOnlyList(_this__u8e3s4) {
  switch (_this__u8e3s4.get_size_woubt6_k$()) {
    case 0:
      return emptyList();
    case 1:
      return listOf(_this__u8e3s4.get_c1px32_k$(0));
    default:
      return _this__u8e3s4;
  }
}
function collectionSizeOrDefault(_this__u8e3s4, default_0) {
  var tmp;
  if (isInterface(_this__u8e3s4, Collection)) {
    tmp = _this__u8e3s4.get_size_woubt6_k$();
  } else {
    tmp = default_0;
  }
  return tmp;
}
function emptyMap() {
  return isInterface(EmptyMap$instance, KtMap) ? EmptyMap$instance : THROW_CCE();
}
function linkedMapOf(pairs) {
  return toMap_1(pairs, LinkedHashMap.new_kotlin_collections_LinkedHashMap_31p40q_k$(mapCapacity(pairs.length)));
}
function plus_0(_this__u8e3s4, map) {
  // Inline function 'kotlin.apply' call
  var this_0 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_40dkn3_k$(_this__u8e3s4);
  this_0.putAll_wgg6cj_k$(map);
  return this_0;
}
function toMap(_this__u8e3s4) {
  switch (_this__u8e3s4.get_size_woubt6_k$()) {
    case 0:
      var tmp = emptyMap();
      break;
    case 1:
      // Inline function 'kotlin.collections.toSingletonMap' call

      tmp = toMutableMap(_this__u8e3s4);
      break;
    default:
      tmp = toMutableMap(_this__u8e3s4);
      break;
  }
  return tmp;
}
function plus_1(_this__u8e3s4, pair) {
  var tmp;
  if (_this__u8e3s4.isEmpty_y1axqb_k$()) {
    tmp = mapOf(pair);
  } else {
    // Inline function 'kotlin.apply' call
    var this_0 = LinkedHashMap.new_kotlin_collections_LinkedHashMap_40dkn3_k$(_this__u8e3s4);
    this_0.put_4fpzoq_k$(pair.first_1, pair.second_1);
    tmp = this_0;
  }
  return tmp;
}
function toMap_0(_this__u8e3s4) {
  if (isInterface(_this__u8e3s4, Collection)) {
    switch (_this__u8e3s4.get_size_woubt6_k$()) {
      case 0:
        var tmp = emptyMap();
        break;
      case 1:
        var tmp_0;
        if (isInterface(_this__u8e3s4, KtList)) {
          tmp_0 = _this__u8e3s4.get_c1px32_k$(0);
        } else {
          tmp_0 = _this__u8e3s4.iterator_jk1svi_k$().next_20eer_k$();
        }

        tmp = mapOf(tmp_0);
        break;
      default:
        tmp = toMap_2(_this__u8e3s4, LinkedHashMap.new_kotlin_collections_LinkedHashMap_31p40q_k$(mapCapacity(_this__u8e3s4.get_size_woubt6_k$())));
        break;
    }
    return tmp;
  }
  return optimizeReadOnlyMap(toMap_2(_this__u8e3s4, LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$()));
}
var EmptyMap$instance;
function toMap_1(_this__u8e3s4, destination) {
  // Inline function 'kotlin.apply' call
  putAll(destination, _this__u8e3s4);
  return destination;
}
function toMutableMap(_this__u8e3s4) {
  return LinkedHashMap.new_kotlin_collections_LinkedHashMap_40dkn3_k$(_this__u8e3s4);
}
function toMap_2(_this__u8e3s4, destination) {
  // Inline function 'kotlin.apply' call
  putAll_0(destination, _this__u8e3s4);
  return destination;
}
function optimizeReadOnlyMap(_this__u8e3s4) {
  switch (_this__u8e3s4.get_size_woubt6_k$()) {
    case 0:
      var tmp = emptyMap();
      break;
    case 1:
      // Inline function 'kotlin.collections.toSingletonMapOrSelf' call

      tmp = _this__u8e3s4;
      break;
    default:
      tmp = _this__u8e3s4;
      break;
  }
  return tmp;
}
function putAll(_this__u8e3s4, pairs) {
  var inductionVariable = 0;
  var last = pairs.length;
  while (inductionVariable < last) {
    var _destruct__k2r9zo = pairs[inductionVariable];
    inductionVariable = inductionVariable + 1 | 0;
    var key = _destruct__k2r9zo.component1_7eebsc_k$();
    var value = _destruct__k2r9zo.component2_7eebsb_k$();
    _this__u8e3s4.put_4fpzoq_k$(key, value);
  }
}
function putAll_0(_this__u8e3s4, pairs) {
  var _iterator__ex2g4s = pairs.iterator_jk1svi_k$();
  while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var _destruct__k2r9zo = _iterator__ex2g4s.next_20eer_k$();
    var key = _destruct__k2r9zo.component1_7eebsc_k$();
    var value = _destruct__k2r9zo.component2_7eebsb_k$();
    _this__u8e3s4.put_4fpzoq_k$(key, value);
  }
}
function hashMapOf(pairs) {
  // Inline function 'kotlin.apply' call
  var this_0 = HashMap.new_kotlin_collections_HashMap_5ewlp_k$(mapCapacity(pairs.length));
  putAll(this_0, pairs);
  return this_0;
}
function emptySet() {
  return EmptySet$instance;
}
function setOf_0(elements) {
  return toSet(elements);
}
var EmptySet$instance;
function optimizeReadOnlySet(_this__u8e3s4) {
  switch (_this__u8e3s4.get_size_woubt6_k$()) {
    case 0:
      return emptySet();
    case 1:
      return setOf(_this__u8e3s4.iterator_jk1svi_k$().next_20eer_k$());
    default:
      return _this__u8e3s4;
  }
}
function hashSetOf(elements) {
  return toCollection(elements, HashSet.new_kotlin_collections_HashSet_9nbh5e_k$(mapCapacity(elements.length)));
}
var EnumEntriesList$static_init_state;
function EnumEntriesList$static_init() {
  var state = EnumEntriesList$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(EnumEntriesList);
  }
  EnumEntriesList$static_init_state = 0;
}
function enumEntries(entries) {
  return EnumEntriesList.new_kotlin_enums_EnumEntriesList_dxc840_k$(entries);
}
function getProgressionLastElement(start, end, step) {
  var tmp;
  if (step > 0) {
    tmp = start >= end ? end : end - differenceModulo(end, start, step) | 0;
  } else if (step < 0) {
    tmp = start <= end ? end : end + differenceModulo(start, end, -step | 0) | 0;
  } else {
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Step is zero.');
  }
  return tmp;
}
function differenceModulo(a, b, c) {
  return mod(mod(a, c) - mod(b, c) | 0, c);
}
function mod(a, b) {
  var mod = a % b | 0;
  return mod >= 0 ? mod : mod + b | 0;
}
var Random$Default$instance;
function Random$Default$getInstance() {
  Random$static_init();
  return Random$Default$instance;
}
var Random$static_init_state;
function Random$static_init() {
  var state = Random$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(Random);
  }
  Random$static_init_state = 0;
  try {
    if (Random$Default$instance === VOID)
      Random$Default.new_kotlin_random_Random_Default_8g3dj6_k$();
  } catch ($p) {
    var reason = $p;
    Random$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function Random_0(seed) {
  return XorWowRandom.new_kotlin_random_XorWowRandom_ms64yk_k$(seed, seed >> 31);
}
function checkRangeBounds(from, until) {
  // Inline function 'kotlin.require' call
  if (!(until > from)) {
    var message = boundsErrorMessage(from, until);
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
  return Unit$instance;
}
function fastLog2(value) {
  // Inline function 'kotlin.countLeadingZeroBits' call
  return 31 - clz32(value) | 0;
}
function boundsErrorMessage(from, until) {
  return 'Random range is empty: [' + toString_1(from) + ', ' + toString_1(until) + ').';
}
function takeUpperBits(_this__u8e3s4, bitCount) {
  return (_this__u8e3s4 >>> (32 - bitCount | 0) | 0) & (-bitCount | 0) >> 31;
}
var XorWowRandom$Companion$instance;
function XorWowRandom$Companion$getInstance() {
  XorWowRandom$static_init();
  return XorWowRandom$Companion$instance;
}
var XorWowRandom$static_init_state;
function XorWowRandom$static_init() {
  var state = XorWowRandom$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(XorWowRandom);
  }
  XorWowRandom$static_init_state = 0;
  try {
    Random$static_init();
    if (XorWowRandom$Companion$instance === VOID)
      new XorWowRandom$Companion();
  } catch ($p) {
    var reason = $p;
    XorWowRandom$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function XorWowRandom$checkInvariants($this) {
  // Inline function 'kotlin.require' call
  if (!!(($this.x_1 | $this.y_1 | $this.z_1 | $this.w_1 | $this.v_1) === 0)) {
    var message = 'Initial state must have at least one non-zero element.';
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
}
var IntRange$Companion$instance;
function IntRange$Companion$getInstance() {
  IntRange$static_init();
  return IntRange$Companion$instance;
}
var IntRange$static_init_state;
function IntRange$static_init() {
  var state = IntRange$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(IntRange);
  }
  IntRange$static_init_state = 0;
  try {
    if (IntRange$Companion$instance === VOID)
      new IntRange$Companion();
  } catch ($p) {
    var reason = $p;
    IntRange$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var IntProgression$Companion$instance;
function appendElement(_this__u8e3s4, element, transform) {
  if (!(transform == null))
    _this__u8e3s4.append_jgojdo_k$(transform(element));
  else {
    if (element == null || isCharSequence(element))
      _this__u8e3s4.append_jgojdo_k$(element);
    else {
      if (element instanceof Char)
        _this__u8e3s4.append_t84oo1_k$(element.value_1);
      else {
        _this__u8e3s4.append_jgojdo_k$(toString_1(element));
      }
    }
  }
}
function trim(_this__u8e3s4) {
  // Inline function 'kotlin.text.trim' call
  var startIndex = 0;
  var endIndex = charSequenceLength(_this__u8e3s4) - 1 | 0;
  var startFound = false;
  $l$loop: while (startIndex <= endIndex) {
    var index = !startFound ? startIndex : endIndex;
    var p0 = charSequenceGet(_this__u8e3s4, index);
    var match = isWhitespace(p0);
    if (!startFound) {
      if (!match)
        startFound = true;
      else
        startIndex = startIndex + 1 | 0;
    } else {
      if (!match)
        break $l$loop;
      else
        endIndex = endIndex - 1 | 0;
    }
  }
  return charSequenceSubSequence(_this__u8e3s4, startIndex, endIndex + 1 | 0);
}
function isBlank(_this__u8e3s4) {
  var tmp$ret$0;
  $l$block: {
    // Inline function 'kotlin.text.all' call
    var inductionVariable = 0;
    while (inductionVariable < charSequenceLength(_this__u8e3s4)) {
      var element = charSequenceGet(_this__u8e3s4, inductionVariable);
      inductionVariable = inductionVariable + 1 | 0;
      if (!isWhitespace(element)) {
        tmp$ret$0 = false;
        break $l$block;
      }
    }
    tmp$ret$0 = true;
  }
  return tmp$ret$0;
}
function padStart(_this__u8e3s4, length, padChar) {
  padChar = padChar === VOID ? Char$__init__impl__fq95zl(32) : padChar;
  return toString_1(padStart_0(isCharSequence(_this__u8e3s4) ? _this__u8e3s4 : THROW_CCE(), length, padChar));
}
function padStart_0(_this__u8e3s4, length, padChar) {
  padChar = padChar === VOID ? Char$__init__impl__fq95zl(32) : padChar;
  if (length < 0)
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Desired length ' + length + ' is less than zero.');
  if (length <= charSequenceLength(_this__u8e3s4))
    return charSequenceSubSequence(_this__u8e3s4, 0, charSequenceLength(_this__u8e3s4));
  var sb = StringBuilder.new_kotlin_text_StringBuilder_wcb3z_k$(length);
  var inductionVariable = 1;
  var last = length - charSequenceLength(_this__u8e3s4) | 0;
  if (inductionVariable <= last)
    do {
      var i = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      sb.append_t84oo1_k$(padChar);
    }
     while (!(i === last));
  sb.append_jgojdo_k$(_this__u8e3s4);
  return sb;
}
var Clock$System$instance;
var Duration$Companion$instance;
function Duration$Companion$getInstance() {
  Duration$static_init();
  return Duration$Companion$instance;
}
var Duration$static_init_state;
function Duration$static_init() {
  var state = Duration$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(Duration);
  }
  Duration$static_init_state = 0;
  try {
    if (Duration$Companion$instance === VOID)
      new Duration$Companion();
  } catch ($p) {
    var reason = $p;
    Duration$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function Duration$__init__impl__o67ohd(rawValue) {
  Duration$static_init();
  return rawValue;
}
function Duration$_get_rawValue__btnzgu($this) {
  return $this;
}
function Duration$_get_value__3ekvbk($this) {
  return shiftRight(Duration$_get_rawValue__btnzgu($this), 1);
}
function Duration$isInNanos($this) {
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  return (convertToInt(Duration$_get_rawValue__btnzgu($this)) & 1) === 0;
}
function Duration$isInMillis($this) {
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  return (convertToInt(Duration$_get_rawValue__btnzgu($this)) & 1) === 1;
}
function Duration$_get_storageUnit__slb9wi($this) {
  return Duration$isInNanos($this) ? DurationUnit$NANOSECONDS$getInstance() : DurationUnit$MILLISECONDS$getInstance();
}
function Duration$unaryMinus_impl_qmjnd0($this) {
  var tmp = negate_0(Duration$_get_value__3ekvbk($this));
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  var tmp$ret$0 = convertToInt(Duration$_get_rawValue__btnzgu($this)) & 1;
  return durationOf(tmp, tmp$ret$0);
}
function Duration$plus_impl_49wltv($this, other) {
  var tmp;
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  if ((convertToInt(Duration$_get_rawValue__btnzgu($this)) & 1) === (convertToInt(Duration$_get_rawValue__btnzgu(other)) & 1)) {
    var tmp_0;
    if (Duration$isInNanos($this)) {
      tmp_0 = durationOfNanosNormalized(add(Duration$_get_value__3ekvbk($this), Duration$_get_value__3ekvbk(other)));
    } else {
      // Inline function 'kotlin.let' call
      var it = addMillisWithoutOverflow(Duration$_get_value__3ekvbk($this), Duration$_get_value__3ekvbk(other));
      var tmp_1;
      if (it === 9223372036854759646n) {
        throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Summing infinite durations of different signs yields an undefined result.');
      } else {
        // Inline function 'kotlin.time.isInfiniteMillis' call
        if (it === 4611686018427387903n || it === -4611686018427387903n) {
          tmp_1 = durationOfMillis(it);
        } else {
          tmp_1 = durationOfMillisNormalized(it);
        }
      }
      tmp_0 = tmp_1;
    }
    tmp = tmp_0;
  } else {
    if (Duration$isInMillis($this)) {
      tmp = Duration$addValuesMixedRanges($this, Duration$_get_value__3ekvbk($this), Duration$_get_value__3ekvbk(other));
    } else {
      tmp = Duration$addValuesMixedRanges($this, Duration$_get_value__3ekvbk(other), Duration$_get_value__3ekvbk($this));
    }
  }
  return tmp;
}
function Duration$addValuesMixedRanges($this, thisMillis, otherNanos) {
  var otherMillis = nanosToMillis(otherNanos);
  var resultMillis = addMillisWithoutOverflow(thisMillis, otherMillis);
  var tmp;
  if (-4611686018426n <= resultMillis ? resultMillis <= 4611686018426n : false) {
    var otherNanoRemainder = subtract(otherNanos, millisToNanos(otherMillis));
    tmp = durationOfNanos(add(millisToNanos(resultMillis), otherNanoRemainder));
  } else {
    tmp = durationOfMillis(resultMillis);
  }
  return tmp;
}
function Duration$isNegative_impl_dzyfr6($this) {
  return Duration$_get_rawValue__btnzgu($this) < 0n;
}
function Duration$isInfinite_impl_twgfcx($this) {
  return Duration$_get_rawValue__btnzgu($this) === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().INFINITE_1) || Duration$_get_rawValue__btnzgu($this) === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().NEG_INFINITE_1);
}
function Duration$isFinite_impl_4eccuc($this) {
  return !Duration$isInfinite_impl_twgfcx($this);
}
function Duration$__get_absoluteValue__impl__iivgv8($this) {
  return Duration$isNegative_impl_dzyfr6($this) ? Duration$unaryMinus_impl_qmjnd0($this) : $this;
}
function Duration$compareTo_impl_ftdocj($this, other) {
  var compareBits = Duration$_get_rawValue__btnzgu($this) ^ Duration$_get_rawValue__btnzgu(other);
  if (compareBits < 0n || (convertToInt(compareBits) & 1) === 0)
    return compareTo_0(Duration$_get_rawValue__btnzgu($this), Duration$_get_rawValue__btnzgu(other));
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  // Inline function 'kotlin.time.Duration.unitDiscriminator' call
  var r = (convertToInt(Duration$_get_rawValue__btnzgu($this)) & 1) - (convertToInt(Duration$_get_rawValue__btnzgu(other)) & 1) | 0;
  return Duration$isNegative_impl_dzyfr6($this) ? -r | 0 : r;
}
function Duration$compareTo_impl_ftdocj_0($this, other) {
  var tmp = ensureNotNull(other);
  return Duration$compareTo_impl_ftdocj($this.rawValue_1, tmp instanceof Duration ? tmp.rawValue_1 : THROW_CCE());
}
function Duration$__get_hoursComponent__impl__bhimka($this) {
  var tmp;
  if (Duration$isInfinite_impl_twgfcx($this)) {
    tmp = 0;
  } else {
    // Inline function 'kotlin.Long.rem' call
    var this_0 = Duration$__get_inWholeHours__impl__mjwij9($this);
    var tmp$ret$0 = modulo(this_0, fromInt_0(24));
    tmp = convertToInt(tmp$ret$0);
  }
  return tmp;
}
function Duration$__get_minutesComponent__impl__iy6gju($this) {
  var tmp;
  if (Duration$isInfinite_impl_twgfcx($this)) {
    tmp = 0;
  } else {
    // Inline function 'kotlin.Long.rem' call
    var this_0 = Duration$__get_inWholeMinutes__impl__9ojn1h($this);
    var tmp$ret$0 = modulo(this_0, fromInt_0(60));
    tmp = convertToInt(tmp$ret$0);
  }
  return tmp;
}
function Duration$__get_secondsComponent__impl__oje7l6($this) {
  var tmp;
  if (Duration$isInfinite_impl_twgfcx($this)) {
    tmp = 0;
  } else {
    // Inline function 'kotlin.Long.rem' call
    var this_0 = Duration$__get_inWholeSeconds__impl__lpv7y3($this);
    var tmp$ret$0 = modulo(this_0, fromInt_0(60));
    tmp = convertToInt(tmp$ret$0);
  }
  return tmp;
}
function Duration$__get_nanosecondsComponent__impl__lrl452($this) {
  var tmp;
  if (Duration$isInfinite_impl_twgfcx($this)) {
    tmp = 0;
  } else if (Duration$isInMillis($this)) {
    // Inline function 'kotlin.Long.rem' call
    var this_0 = Duration$_get_value__3ekvbk($this);
    var tmp$ret$0 = modulo(this_0, fromInt_0(1000));
    tmp = convertToInt(millisToNanos(tmp$ret$0));
  } else {
    var tmp0 = Duration$_get_value__3ekvbk($this);
    // Inline function 'kotlin.Long.rem' call
    var other = 1000000000;
    var tmp$ret$1 = modulo(tmp0, fromInt_0(other));
    tmp = convertToInt(tmp$ret$1);
  }
  return tmp;
}
function Duration$toLong_impl_4kvk4m($this, unit) {
  var tmp0_subject = Duration$_get_rawValue__btnzgu($this);
  return tmp0_subject === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().INFINITE_1) ? 9223372036854775807n : tmp0_subject === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().NEG_INFINITE_1) ? -9223372036854775808n : convertDurationUnit_0(Duration$_get_value__3ekvbk($this), Duration$_get_storageUnit__slb9wi($this), unit);
}
function Duration$__get_inWholeDays__impl__or2mtv($this) {
  return Duration$toLong_impl_4kvk4m($this, DurationUnit$DAYS$getInstance());
}
function Duration$__get_inWholeHours__impl__mjwij9($this) {
  return Duration$toLong_impl_4kvk4m($this, DurationUnit$HOURS$getInstance());
}
function Duration$__get_inWholeMinutes__impl__9ojn1h($this) {
  return Duration$toLong_impl_4kvk4m($this, DurationUnit$MINUTES$getInstance());
}
function Duration$__get_inWholeSeconds__impl__lpv7y3($this) {
  return Duration$toLong_impl_4kvk4m($this, DurationUnit$SECONDS$getInstance());
}
function Duration$__get_inWholeMilliseconds__impl__2gww1a($this) {
  return Duration$isInMillis($this) && Duration$isFinite_impl_4eccuc($this) ? Duration$_get_value__3ekvbk($this) : Duration$toLong_impl_4kvk4m($this, DurationUnit$MILLISECONDS$getInstance());
}
function Duration$toString_impl_o0n4dt($this) {
  var tmp0_subject = Duration$_get_rawValue__btnzgu($this);
  var tmp;
  if (tmp0_subject === 0n) {
    tmp = '0s';
  } else if (tmp0_subject === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().INFINITE_1)) {
    tmp = 'Infinity';
  } else if (tmp0_subject === Duration$_get_rawValue__btnzgu(Duration$Companion$getInstance().NEG_INFINITE_1)) {
    tmp = '-Infinity';
  } else {
    var isNegative = Duration$isNegative_impl_dzyfr6($this);
    // Inline function 'kotlin.text.buildString' call
    // Inline function 'kotlin.apply' call
    var this_0 = StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$();
    if (isNegative) {
      this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(45));
    }
    // Inline function 'kotlin.time.Duration.toComponents' call
    var this_1 = Duration$__get_absoluteValue__impl__iivgv8($this);
    var tmp0 = Duration$__get_inWholeDays__impl__or2mtv(this_1);
    var tmp2 = Duration$__get_hoursComponent__impl__bhimka(this_1);
    var tmp4 = Duration$__get_minutesComponent__impl__iy6gju(this_1);
    var tmp6 = Duration$__get_secondsComponent__impl__oje7l6(this_1);
    var nanoseconds = Duration$__get_nanosecondsComponent__impl__lrl452(this_1);
    var hasDays = !(tmp0 === 0n);
    var hasHours = !(tmp2 === 0);
    var hasMinutes = !(tmp4 === 0);
    var hasSeconds = !(tmp6 === 0) || !(nanoseconds === 0);
    var components = 0;
    if (hasDays) {
      this_0.append_nba67c_k$(tmp0).append_t84oo1_k$(Char$__init__impl__fq95zl(100));
      components = components + 1 | 0;
    }
    if (hasHours || (hasDays && (hasMinutes || hasSeconds))) {
      var _unary__edvuaz = components;
      components = _unary__edvuaz + 1 | 0;
      if (_unary__edvuaz > 0) {
        this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(32));
      }
      this_0.append_uppzia_k$(tmp2).append_t84oo1_k$(Char$__init__impl__fq95zl(104));
    }
    if (hasMinutes || (hasSeconds && (hasHours || hasDays))) {
      var _unary__edvuaz_0 = components;
      components = _unary__edvuaz_0 + 1 | 0;
      if (_unary__edvuaz_0 > 0) {
        this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(32));
      }
      this_0.append_uppzia_k$(tmp4).append_t84oo1_k$(Char$__init__impl__fq95zl(109));
    }
    if (hasSeconds) {
      var _unary__edvuaz_1 = components;
      components = _unary__edvuaz_1 + 1 | 0;
      if (_unary__edvuaz_1 > 0) {
        this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(32));
      }
      if (!(tmp6 === 0) || hasDays || hasHours || hasMinutes) {
        Duration$appendFractional($this, this_0, tmp6, nanoseconds, 9, 's', false);
      } else if (nanoseconds >= 1000000) {
        Duration$appendFractional($this, this_0, nanoseconds / 1000000 | 0, nanoseconds % 1000000 | 0, 6, 'ms', false);
      } else if (nanoseconds >= 1000) {
        Duration$appendFractional($this, this_0, nanoseconds / 1000 | 0, nanoseconds % 1000 | 0, 3, 'us', false);
      } else
        this_0.append_uppzia_k$(nanoseconds).append_22ad7x_k$('ns');
    }
    if (isNegative && components > 1) {
      this_0.insert_fk2kg4_k$(1, Char$__init__impl__fq95zl(40)).append_t84oo1_k$(Char$__init__impl__fq95zl(41));
    }
    tmp = this_0.toString();
  }
  return tmp;
}
function Duration$appendFractional($this, $receiver, whole, fractional, fractionalSize, unit, isoZeroes) {
  $receiver.append_uppzia_k$(whole);
  if (!(fractional === 0)) {
    $receiver.append_t84oo1_k$(Char$__init__impl__fq95zl(46));
    var fracString = padStart(fractional.toString(), fractionalSize, Char$__init__impl__fq95zl(48));
    var tmp$ret$0;
    $l$block: {
      // Inline function 'kotlin.text.indexOfLast' call
      var inductionVariable = charSequenceLength(fracString) - 1 | 0;
      if (0 <= inductionVariable)
        do {
          var index = inductionVariable;
          inductionVariable = inductionVariable + -1 | 0;
          if (!(charSequenceGet(fracString, index) === Char$__init__impl__fq95zl(48))) {
            tmp$ret$0 = index;
            break $l$block;
          }
        }
         while (0 <= inductionVariable);
      tmp$ret$0 = -1;
    }
    var nonZeroDigits = tmp$ret$0 + 1 | 0;
    if (!isoZeroes && nonZeroDigits < 3) {
      // Inline function 'kotlin.text.appendRange' call
      $receiver.appendRange_arc5oa_k$(fracString, 0, nonZeroDigits);
    } else {
      // Inline function 'kotlin.text.appendRange' call
      var endIndex = imul_0((nonZeroDigits + 2 | 0) / 3 | 0, 3);
      $receiver.appendRange_arc5oa_k$(fracString, 0, endIndex);
    }
  }
  $receiver.append_22ad7x_k$(unit);
}
function Duration$hashCode_impl_29h7ky($this) {
  return getBigIntHashCode($this);
}
function Duration$equals_impl_1dwio2($this, other) {
  if (!(other instanceof Duration))
    return false;
  if (!($this === other.rawValue_1))
    return false;
  return true;
}
function durationOfMillis(normalMillis) {
  var tmp = Duration$Companion$getInstance();
  // Inline function 'kotlin.Long.plus' call
  var this_0 = shiftLeft(normalMillis, 1);
  var tmp$ret$0 = add(this_0, fromInt_0(1));
  return tmp.fromRawValue_4p1ekh_k$(tmp$ret$0);
}
function toDuration(_this__u8e3s4, unit) {
  var valueInNs = convertDurationUnit(_this__u8e3s4, unit, DurationUnit$NANOSECONDS$getInstance());
  // Inline function 'kotlin.require' call
  if (!!isNaN_0(valueInNs)) {
    var message = 'Duration value cannot be NaN.';
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$(toString_1(message));
  }
  var nanos = roundToLong(valueInNs);
  var tmp;
  if (-4611686018426999999n <= nanos ? nanos <= 4611686018426999999n : false) {
    tmp = durationOfNanos(nanos);
  } else {
    var millis = roundToLong(convertDurationUnit(_this__u8e3s4, unit, DurationUnit$MILLISECONDS$getInstance()));
    tmp = durationOfMillisNormalized(millis);
  }
  return tmp;
}
function durationOf(normalValue, unitDiscriminator) {
  var tmp = Duration$Companion$getInstance();
  // Inline function 'kotlin.Long.plus' call
  var this_0 = shiftLeft(normalValue, 1);
  var tmp$ret$0 = add(this_0, fromInt_0(unitDiscriminator));
  return tmp.fromRawValue_4p1ekh_k$(tmp$ret$0);
}
function durationOfNanosNormalized(nanos) {
  var tmp;
  if (-4611686018426999999n <= nanos ? nanos <= 4611686018426999999n : false) {
    tmp = durationOfNanos(nanos);
  } else {
    tmp = durationOfMillis(nanosToMillis(nanos));
  }
  return tmp;
}
function addMillisWithoutOverflow(_this__u8e3s4, other) {
  var tmp;
  // Inline function 'kotlin.time.isInfiniteMillis' call
  if (_this__u8e3s4 === 4611686018427387903n || _this__u8e3s4 === -4611686018427387903n) {
    var tmp_0;
    var tmp_1;
    // Inline function 'kotlin.time.isFiniteMillis' call
    if (-4611686018427387903n < other && other < 4611686018427387903n) {
      tmp_1 = true;
    } else {
      // Inline function 'kotlin.time.sameSign' call
      tmp_1 = (_this__u8e3s4 ^ other) >= 0n;
    }
    if (tmp_1) {
      tmp_0 = _this__u8e3s4;
    } else {
      tmp_0 = 9223372036854759646n;
    }
    tmp = tmp_0;
  } else {
    // Inline function 'kotlin.time.isInfiniteMillis' call
    if (other === 4611686018427387903n || other === -4611686018427387903n) {
      tmp = other;
    } else {
      tmp = coerceIn(add(_this__u8e3s4, other), -4611686018427387903n, 4611686018427387903n);
    }
  }
  return tmp;
}
function durationOfMillisNormalized(millis) {
  var tmp;
  if (-4611686018426n <= millis ? millis <= 4611686018426n : false) {
    tmp = durationOfNanos(millisToNanos(millis));
  } else {
    tmp = durationOfMillis(coerceIn(millis, -4611686018427387903n, 4611686018427387903n));
  }
  return tmp;
}
function nanosToMillis(nanos) {
  // Inline function 'kotlin.Long.div' call
  return divide(nanos, fromInt_0(1000000));
}
function millisToNanos(millis) {
  // Inline function 'kotlin.Long.times' call
  return multiply(millis, fromInt_0(1000000));
}
function durationOfNanos(normalNanos) {
  return Duration$Companion$getInstance().fromRawValue_4p1ekh_k$(shiftLeft(normalNanos, 1));
}
function get_POWERS_OF_TEN() {
  _init_properties_Instant_kt__2myitt();
  return POWERS_OF_TEN;
}
var POWERS_OF_TEN;
var asciiDigitPositionsInIsoStringAfterYear;
var colonsInIsoOffsetString;
var asciiDigitsInIsoOffsetString;
var Instant$Companion$instance;
function Instant$Companion$getInstance() {
  Instant$static_init();
  return Instant$Companion$instance;
}
var Instant$static_init_state;
function Instant$static_init() {
  var state = Instant$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(Instant);
  }
  Instant$static_init_state = 0;
  try {
    if (Instant$Companion$instance === VOID)
      new Instant$Companion();
  } catch ($p) {
    var reason = $p;
    Instant$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
function formatIso(instant) {
  _init_properties_Instant_kt__2myitt();
  // Inline function 'kotlin.text.buildString' call
  // Inline function 'kotlin.apply' call
  var this_0 = StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$();
  var ldt = UnboundLocalDateTime$Companion$instance.fromInstant_3cg6u3_k$(instant);
  var number = ldt.year_1;
  // Inline function 'kotlin.math.absoluteValue' call
  if (abs(number) < 1000) {
    var innerBuilder = StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$();
    if (number >= 0) {
      // Inline function 'kotlin.text.deleteAt' call
      innerBuilder.append_uppzia_k$(number + 10000 | 0).deleteAt_mq1vvq_k$(0);
    } else {
      // Inline function 'kotlin.text.deleteAt' call
      innerBuilder.append_uppzia_k$(number - 10000 | 0).deleteAt_mq1vvq_k$(1);
    }
    this_0.append_jgojdo_k$(innerBuilder);
  } else {
    if (number >= 10000) {
      this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(43));
    }
    this_0.append_uppzia_k$(number);
  }
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(45));
  formatIso$appendTwoDigits(this_0, this_0, ldt.month_1);
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(45));
  formatIso$appendTwoDigits(this_0, this_0, ldt.day_1);
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(84));
  formatIso$appendTwoDigits(this_0, this_0, ldt.hour_1);
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(58));
  formatIso$appendTwoDigits(this_0, this_0, ldt.minute_1);
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(58));
  formatIso$appendTwoDigits(this_0, this_0, ldt.second_1);
  if (!(ldt.nanosecond_1 === 0)) {
    this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(46));
    var zerosToStrip = 0;
    while ((ldt.nanosecond_1 % get_POWERS_OF_TEN()[zerosToStrip + 1 | 0] | 0) === 0) {
      zerosToStrip = zerosToStrip + 1 | 0;
    }
    zerosToStrip = zerosToStrip - (zerosToStrip % 3 | 0) | 0;
    var numberToOutput = ldt.nanosecond_1 / get_POWERS_OF_TEN()[zerosToStrip] | 0;
    this_0.append_22ad7x_k$(substring((numberToOutput + get_POWERS_OF_TEN()[9 - zerosToStrip | 0] | 0).toString(), 1));
  }
  this_0.append_t84oo1_k$(Char$__init__impl__fq95zl(90));
  return this_0.toString();
}
var UnboundLocalDateTime$Companion$instance;
function formatIso$appendTwoDigits(_this__u8e3s4, $this_buildString, number) {
  if (number < 10) {
    _this__u8e3s4.append_t84oo1_k$(Char$__init__impl__fq95zl(48));
  }
  $this_buildString.append_uppzia_k$(number);
}
var properties_initialized_Instant_kt_xip69;
function _init_properties_Instant_kt__2myitt() {
  var state = properties_initialized_Instant_kt_xip69;
  if (!state)
    return Unit$instance;
  if (state === 2)
    staticInitializationFailureWithClassName();
  properties_initialized_Instant_kt_xip69 = 0;
  try {
    // Inline function 'kotlin.intArrayOf' call
    POWERS_OF_TEN = new Int32Array([1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000]);
    // Inline function 'kotlin.intArrayOf' call
    asciiDigitPositionsInIsoStringAfterYear = new Int32Array([1, 2, 4, 5, 7, 8, 10, 11, 13, 14]);
    // Inline function 'kotlin.intArrayOf' call
    colonsInIsoOffsetString = new Int32Array([3, 6]);
    // Inline function 'kotlin.intArrayOf' call
    asciiDigitsInIsoOffsetString = new Int32Array([1, 2, 4, 5, 7, 8]);
  } catch ($p) {
    var reason = $p;
    properties_initialized_Instant_kt_xip69 = 2;
    staticInitializationFailure(reason);
  }
}
function TimeSource$Monotonic$ValueTimeMark$__init__impl__3d0q0g(reading) {
  return reading;
}
function TimeSource$Monotonic$ValueTimeMark$__get_reading__impl__saebyh($this) {
  return $this;
}
function TimeSource$Monotonic$ValueTimeMark$elapsedNow_impl_1lkzus($this) {
  return MonotonicTimeSource$getInstance().elapsedFrom_6e5kl0_k$($this);
}
function TimeSource$Monotonic$ValueTimeMark$minus_impl_ihn8gc($this, other) {
  if (!(other instanceof TimeSource$Monotonic$ValueTimeMark))
    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Subtracting or comparing time marks from different time sources is not possible: ' + TimeSource$Monotonic$ValueTimeMark$toString_impl_jh8j3i($this) + ' and ' + toString_1(other));
  return TimeSource$Monotonic$ValueTimeMark$minus_impl_ihn8gc_0($this, other.reading_1);
}
function TimeSource$Monotonic$ValueTimeMark$minus_impl_ihn8gc_0($this, other) {
  return MonotonicTimeSource$getInstance().differenceBetween_jd3lpt_k$($this, other);
}
function TimeSource$Monotonic$ValueTimeMark$toString_impl_jh8j3i($this) {
  return 'ValueTimeMark(' + 'reading=' + toString_1($this) + ')';
}
function TimeSource$Monotonic$ValueTimeMark$hashCode_impl_tspm2r($this) {
  return hashCode($this);
}
function TimeSource$Monotonic$ValueTimeMark$equals_impl_8yi8x($this, other) {
  if (!(other instanceof TimeSource$Monotonic$ValueTimeMark))
    return false;
  var tmp0_other_with_cast = other.reading_1;
  if (!equals($this, tmp0_other_with_cast))
    return false;
  return true;
}
function TimeSource$Monotonic$ValueTimeMark$compareTo_impl_emhupw($this, other) {
  var tmp = ensureNotNull(other);
  return $this.compareTo_9t8y3r_k$(isInterface(tmp, ComparableTimeMark) ? tmp : THROW_CCE());
}
var TimeSource$Monotonic$instance;
var Result$Companion$instance;
function Result$__init__impl__6qmjmw(value) {
  return value;
}
function Result$__get_value__impl__988e58($this) {
  return $this;
}
function Result$exceptionOrNull_impl_zaq091($this) {
  var tmp;
  if (Result$__get_value__impl__988e58($this) instanceof Result$Failure) {
    tmp = Result$__get_value__impl__988e58($this).exception_1;
  } else {
    tmp = null;
  }
  return tmp;
}
function Result$toString_impl_tkvsqu($this) {
  var tmp;
  if (Result$__get_value__impl__988e58($this) instanceof Result$Failure) {
    tmp = Result$__get_value__impl__988e58($this).toString();
  } else {
    tmp = 'Success(' + toString_0(Result$__get_value__impl__988e58($this)) + ')';
  }
  return tmp;
}
function Result$hashCode_impl_jp2cff($this) {
  return $this == null ? 0 : hashCode($this);
}
function Result$equals_impl_twazd3($this, other) {
  if (!(other instanceof Result))
    return false;
  var tmp0_other_with_cast = other.value_1;
  if (!equals($this, tmp0_other_with_cast))
    return false;
  return true;
}
function createFailure(exception) {
  return new Result$Failure(exception);
}
function to(_this__u8e3s4, that) {
  return new Pair(_this__u8e3s4, that);
}
var GamePhase$static_init_state;
function GamePhase$static_init() {
  var state = GamePhase$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(GamePhase);
  }
  GamePhase$static_init_state = 0;
  try {
    GamePhase$LOBBY$instance = new GamePhase('LOBBY', 0);
    GamePhase$QUESTION_CREATION$instance = new GamePhase('QUESTION_CREATION', 1);
    GamePhase$ANSWERING$instance = new GamePhase('ANSWERING', 2);
    GamePhase$DISTRIBUTION$instance = new GamePhase('DISTRIBUTION', 3);
    GamePhase$INVESTIGATION$instance = new GamePhase('INVESTIGATION', 4);
    GamePhase$FINISHED$instance = new GamePhase('FINISHED', 5);
  } catch ($p) {
    var reason = $p;
    GamePhase$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var GamePhase$LOBBY$instance;
var GamePhase$QUESTION_CREATION$instance;
var GamePhase$ANSWERING$instance;
var GamePhase$DISTRIBUTION$instance;
var GamePhase$INVESTIGATION$instance;
var GamePhase$FINISHED$instance;
function GamePhase$LOBBY$getInstance() {
  GamePhase$static_init();
  return GamePhase$LOBBY$instance;
}
function GamePhase$QUESTION_CREATION$getInstance() {
  GamePhase$static_init();
  return GamePhase$QUESTION_CREATION$instance;
}
function GamePhase$ANSWERING$getInstance() {
  GamePhase$static_init();
  return GamePhase$ANSWERING$instance;
}
function GamePhase$DISTRIBUTION$getInstance() {
  GamePhase$static_init();
  return GamePhase$DISTRIBUTION$instance;
}
function GamePhase$INVESTIGATION$getInstance() {
  GamePhase$static_init();
  return GamePhase$INVESTIGATION$instance;
}
function GamePhase$FINISHED$getInstance() {
  GamePhase$static_init();
  return GamePhase$FINISHED$instance;
}
var GameRound$static_init_state;
function GameRound$static_init() {
  var state = GameRound$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(GameRound);
  }
  GameRound$static_init_state = 0;
  try {
    GameRound$ROUND_1$instance = new GameRound('ROUND_1', 0);
    GameRound$ROUND_2$instance = new GameRound('ROUND_2', 1);
    GameRound$ROUND_3$instance = new GameRound('ROUND_3', 2);
  } catch ($p) {
    var reason = $p;
    GameRound$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var GameRound$ROUND_1$instance;
var GameRound$ROUND_2$instance;
var GameRound$ROUND_3$instance;
function GameRound$ROUND_1$getInstance() {
  GameRound$static_init();
  return GameRound$ROUND_1$instance;
}
function GameRound$ROUND_2$getInstance() {
  GameRound$static_init();
  return GameRound$ROUND_2$instance;
}
function GameRound$ROUND_3$getInstance() {
  GameRound$static_init();
  return GameRound$ROUND_3$instance;
}
var PlayerRole$static_init_state;
function PlayerRole$static_init() {
  var state = PlayerRole$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(PlayerRole);
  }
  PlayerRole$static_init_state = 0;
  try {
    PlayerRole$DETECTIVE$instance = new PlayerRole('DETECTIVE', 0);
    PlayerRole$JOKER$instance = new PlayerRole('JOKER', 1);
  } catch ($p) {
    var reason = $p;
    PlayerRole$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var PlayerRole$DETECTIVE$instance;
var PlayerRole$JOKER$instance;
function PlayerRole$DETECTIVE$getInstance() {
  PlayerRole$static_init();
  return PlayerRole$DETECTIVE$instance;
}
function PlayerRole$JOKER$getInstance() {
  PlayerRole$static_init();
  return PlayerRole$JOKER$instance;
}
var EliminationReason$static_init_state;
function EliminationReason$static_init() {
  var state = EliminationReason$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(EliminationReason);
  }
  EliminationReason$static_init_state = 0;
  try {
    EliminationReason$ORDINARY_MISTAKES$instance = new EliminationReason('ORDINARY_MISTAKES', 0);
    EliminationReason$ROUND_1_QUALIFICATION_FAILED$instance = new EliminationReason('ROUND_1_QUALIFICATION_FAILED', 1);
    EliminationReason$ROUND_2_QUALIFICATION_FAILED$instance = new EliminationReason('ROUND_2_QUALIFICATION_FAILED', 2);
    EliminationReason$SECOND_WRONG_JOKER_IDENTIFICATION$instance = new EliminationReason('SECOND_WRONG_JOKER_IDENTIFICATION', 3);
    EliminationReason$COLLECTIVE_JOKER_IDENTIFICATION_PENALTY$instance = new EliminationReason('COLLECTIVE_JOKER_IDENTIFICATION_PENALTY', 4);
  } catch ($p) {
    var reason = $p;
    EliminationReason$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var EliminationReason$ORDINARY_MISTAKES$instance;
var EliminationReason$ROUND_1_QUALIFICATION_FAILED$instance;
var EliminationReason$ROUND_2_QUALIFICATION_FAILED$instance;
var EliminationReason$SECOND_WRONG_JOKER_IDENTIFICATION$instance;
var EliminationReason$COLLECTIVE_JOKER_IDENTIFICATION_PENALTY$instance;
function EliminationReason$ORDINARY_MISTAKES$getInstance() {
  EliminationReason$static_init();
  return EliminationReason$ORDINARY_MISTAKES$instance;
}
function EliminationReason$ROUND_1_QUALIFICATION_FAILED$getInstance() {
  EliminationReason$static_init();
  return EliminationReason$ROUND_1_QUALIFICATION_FAILED$instance;
}
function EliminationReason$ROUND_2_QUALIFICATION_FAILED$getInstance() {
  EliminationReason$static_init();
  return EliminationReason$ROUND_2_QUALIFICATION_FAILED$instance;
}
function EliminationReason$SECOND_WRONG_JOKER_IDENTIFICATION$getInstance() {
  EliminationReason$static_init();
  return EliminationReason$SECOND_WRONG_JOKER_IDENTIFICATION$instance;
}
function EliminationReason$COLLECTIVE_JOKER_IDENTIFICATION_PENALTY$getInstance() {
  EliminationReason$static_init();
  return EliminationReason$COLLECTIVE_JOKER_IDENTIFICATION_PENALTY$instance;
}
var ChallengeType$static_init_state;
function ChallengeType$static_init() {
  var state = ChallengeType$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(ChallengeType);
  }
  ChallengeType$static_init_state = 0;
  try {
    ChallengeType$Q1_WHO_ANSWERED_MY_QUESTIONS$instance = new ChallengeType('Q1_WHO_ANSWERED_MY_QUESTIONS', 0);
    ChallengeType$Q2_WHOSE_QUESTIONS_DID_I_ANSWER$instance = new ChallengeType('Q2_WHOSE_QUESTIONS_DID_I_ANSWER', 1);
    ChallengeType$Q3_WHOSE_QUESTIONS_AM_I_HOLDING$instance = new ChallengeType('Q3_WHOSE_QUESTIONS_AM_I_HOLDING', 2);
    ChallengeType$Q4_WHOSE_ANSWERS_AM_I_HOLDING$instance = new ChallengeType('Q4_WHOSE_ANSWERS_AM_I_HOLDING', 3);
  } catch ($p) {
    var reason = $p;
    ChallengeType$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var ChallengeType$Q1_WHO_ANSWERED_MY_QUESTIONS$instance;
var ChallengeType$Q2_WHOSE_QUESTIONS_DID_I_ANSWER$instance;
var ChallengeType$Q3_WHOSE_QUESTIONS_AM_I_HOLDING$instance;
var ChallengeType$Q4_WHOSE_ANSWERS_AM_I_HOLDING$instance;
function ChallengeType$values() {
  ChallengeType$static_init();
  return [ChallengeType$Q1_WHO_ANSWERED_MY_QUESTIONS$getInstance(), ChallengeType$Q2_WHOSE_QUESTIONS_DID_I_ANSWER$getInstance(), ChallengeType$Q3_WHOSE_QUESTIONS_AM_I_HOLDING$getInstance(), ChallengeType$Q4_WHOSE_ANSWERS_AM_I_HOLDING$getInstance()];
}
function get_entries() {
  ChallengeType$static_init();
  if (ChallengeType$ENTRIES == null)
    ChallengeType$ENTRIES = enumEntries(ChallengeType$values());
  return ChallengeType$ENTRIES;
}
function ChallengeType$Q1_WHO_ANSWERED_MY_QUESTIONS$getInstance() {
  ChallengeType$static_init();
  return ChallengeType$Q1_WHO_ANSWERED_MY_QUESTIONS$instance;
}
function ChallengeType$Q2_WHOSE_QUESTIONS_DID_I_ANSWER$getInstance() {
  ChallengeType$static_init();
  return ChallengeType$Q2_WHOSE_QUESTIONS_DID_I_ANSWER$instance;
}
function ChallengeType$Q3_WHOSE_QUESTIONS_AM_I_HOLDING$getInstance() {
  ChallengeType$static_init();
  return ChallengeType$Q3_WHOSE_QUESTIONS_AM_I_HOLDING$instance;
}
function ChallengeType$Q4_WHOSE_ANSWERS_AM_I_HOLDING$getInstance() {
  ChallengeType$static_init();
  return ChallengeType$Q4_WHOSE_ANSWERS_AM_I_HOLDING$instance;
}
var ChallengeType$ENTRIES;
var JokerStatus$static_init_state;
function JokerStatus$static_init() {
  var state = JokerStatus$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(JokerStatus);
  }
  JokerStatus$static_init_state = 0;
  try {
    JokerStatus$ACTIVE$instance = new JokerStatus('ACTIVE', 0);
    JokerStatus$WON$instance = new JokerStatus('WON', 1);
    JokerStatus$LOST$instance = new JokerStatus('LOST', 2);
  } catch ($p) {
    var reason = $p;
    JokerStatus$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var JokerStatus$ACTIVE$instance;
var JokerStatus$WON$instance;
var JokerStatus$LOST$instance;
function JokerStatus$ACTIVE$getInstance() {
  JokerStatus$static_init();
  return JokerStatus$ACTIVE$instance;
}
function JokerStatus$WON$getInstance() {
  JokerStatus$static_init();
  return JokerStatus$WON$instance;
}
function JokerStatus$LOST$getInstance() {
  JokerStatus$static_init();
  return JokerStatus$LOST$instance;
}
var GameWinnerType$static_init_state;
function GameWinnerType$static_init() {
  var state = GameWinnerType$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(GameWinnerType);
  }
  GameWinnerType$static_init_state = 0;
  try {
    GameWinnerType$NONE$instance = new GameWinnerType('NONE', 0);
    GameWinnerType$REGULAR$instance = new GameWinnerType('REGULAR', 1);
    GameWinnerType$JOKER$instance = new GameWinnerType('JOKER', 2);
  } catch ($p) {
    var reason = $p;
    GameWinnerType$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var GameWinnerType$NONE$instance;
var GameWinnerType$REGULAR$instance;
var GameWinnerType$JOKER$instance;
function GameWinnerType$NONE$getInstance() {
  GameWinnerType$static_init();
  return GameWinnerType$NONE$instance;
}
function GameWinnerType$REGULAR$getInstance() {
  GameWinnerType$static_init();
  return GameWinnerType$REGULAR$instance;
}
function GameWinnerType$JOKER$getInstance() {
  GameWinnerType$static_init();
  return GameWinnerType$JOKER$instance;
}
var WillStatus$static_init_state;
function WillStatus$static_init() {
  var state = WillStatus$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(WillStatus);
  }
  WillStatus$static_init_state = 0;
  try {
    WillStatus$UNAVAILABLE$instance = new WillStatus('UNAVAILABLE', 0);
    WillStatus$PENDING$instance = new WillStatus('PENDING', 1);
    WillStatus$SUBMITTED$instance = new WillStatus('SUBMITTED', 2);
    WillStatus$SKIPPED$instance = new WillStatus('SKIPPED', 3);
    WillStatus$EXPIRED$instance = new WillStatus('EXPIRED', 4);
  } catch ($p) {
    var reason = $p;
    WillStatus$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var WillStatus$UNAVAILABLE$instance;
var WillStatus$PENDING$instance;
var WillStatus$SUBMITTED$instance;
var WillStatus$SKIPPED$instance;
var WillStatus$EXPIRED$instance;
function WillStatus$UNAVAILABLE$getInstance() {
  WillStatus$static_init();
  return WillStatus$UNAVAILABLE$instance;
}
function WillStatus$PENDING$getInstance() {
  WillStatus$static_init();
  return WillStatus$PENDING$instance;
}
function WillStatus$SUBMITTED$getInstance() {
  WillStatus$static_init();
  return WillStatus$SUBMITTED$instance;
}
function WillStatus$SKIPPED$getInstance() {
  WillStatus$static_init();
  return WillStatus$SKIPPED$instance;
}
var WillType$static_init_state;
function WillType$static_init() {
  var state = WillType$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(WillType);
  }
  WillType$static_init_state = 0;
  try {
    WillType$ACCUSATION$instance = new WillType('ACCUSATION', 0);
    WillType$REVELATION$instance = new WillType('REVELATION', 1);
    WillType$QUESTION$instance = new WillType('QUESTION', 2);
  } catch ($p) {
    var reason = $p;
    WillType$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var WillType$ACCUSATION$instance;
var WillType$REVELATION$instance;
var WillType$QUESTION$instance;
function WillType$values() {
  WillType$static_init();
  return [WillType$ACCUSATION$getInstance(), WillType$REVELATION$getInstance(), WillType$QUESTION$getInstance()];
}
function get_entries_0() {
  WillType$static_init();
  if (WillType$ENTRIES == null)
    WillType$ENTRIES = enumEntries(WillType$values());
  return WillType$ENTRIES;
}
function WillType$ACCUSATION$getInstance() {
  WillType$static_init();
  return WillType$ACCUSATION$instance;
}
function WillType$REVELATION$getInstance() {
  WillType$static_init();
  return WillType$REVELATION$instance;
}
function WillType$QUESTION$getInstance() {
  WillType$static_init();
  return WillType$QUESTION$instance;
}
var WillType$ENTRIES;
var PlayerProgress$Companion$instance;
function PlayerProgress$Companion$getInstance() {
  PlayerProgress$static_init();
  return PlayerProgress$Companion$instance;
}
var PlayerProgress$static_init_state;
function PlayerProgress$static_init() {
  var state = PlayerProgress$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(PlayerProgress);
  }
  PlayerProgress$static_init_state = 0;
  try {
    if (PlayerProgress$Companion$instance === VOID)
      new PlayerProgress$Companion();
  } catch ($p) {
    var reason = $p;
    PlayerProgress$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var GuessValidationResult$PlayerEliminated$instance;
function GuessValidationResult$PlayerEliminated$getInstance() {
  if (GuessValidationResult$PlayerEliminated$instance === VOID)
    new GuessValidationResult$PlayerEliminated();
  return GuessValidationResult$PlayerEliminated$instance;
}
var JokerIdentificationResult$IncorrectSecondEliminated$instance;
function JokerIdentificationResult$IncorrectSecondEliminated$getInstance() {
  if (JokerIdentificationResult$IncorrectSecondEliminated$instance === VOID)
    new JokerIdentificationResult$IncorrectSecondEliminated();
  return JokerIdentificationResult$IncorrectSecondEliminated$instance;
}
var ChatLog$Companion$instance;
var ChatLog$static_init_state;
var WireEncoding$instance;
function AssignmentSolver$generateDerangement($this, players, random) {
  var n = players.get_size_woubt6_k$();
  var inductionVariable = 1;
  if (inductionVariable <= 100)
    do {
      var retry = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      var shuffled_0 = shuffled(players, random);
      var isDerangement = true;
      var inductionVariable_0 = 0;
      if (inductionVariable_0 < n)
        $l$loop: do {
          var i = inductionVariable_0;
          inductionVariable_0 = inductionVariable_0 + 1 | 0;
          if (shuffled_0.get_c1px32_k$(i) === players.get_c1px32_k$(i)) {
            isDerangement = false;
            break $l$loop;
          }
        }
         while (inductionVariable_0 < n);
      if (isDerangement)
        return shuffled_0;
    }
     while (inductionVariable <= 100);
  return null;
}
function AssignmentSolver$assignRecipients($this, players, packages, random) {
  var n = packages.get_size_woubt6_k$();
  var inductionVariable = 1;
  if (inductionVariable <= 100)
    do {
      var retry = inductionVariable;
      inductionVariable = inductionVariable + 1 | 0;
      var shuffledRecipients = shuffled(players, random);
      var valid = true;
      var inductionVariable_0 = 0;
      if (inductionVariable_0 < n)
        $l$loop: do {
          var i = inductionVariable_0;
          inductionVariable_0 = inductionVariable_0 + 1 | 0;
          var _destruct__k2r9zo = packages.get_c1px32_k$(i);
          var author = _destruct__k2r9zo.component1_7eebsc_k$();
          var answerer = _destruct__k2r9zo.component2_7eebsb_k$();
          var recipient = shuffledRecipients.get_c1px32_k$(i);
          if (recipient === author || recipient === answerer) {
            valid = false;
            break $l$loop;
          }
        }
         while (inductionVariable_0 < n);
      if (valid)
        return shuffledRecipients;
    }
     while (inductionVariable <= 100);
  return null;
}
var RuleSetVersion$static_init_state;
function RuleSetVersion$static_init() {
  var state = RuleSetVersion$static_init_state;
  if (!state)
    return Unit$instance;
  if (state === 2) {
    staticInitializationFailureWithClassName(RuleSetVersion);
  }
  RuleSetVersion$static_init_state = 0;
  try {
    RuleSetVersion$V1_CLASSIC$instance = new RuleSetVersion('V1_CLASSIC', 0);
    RuleSetVersion$V2_PROPORTIONAL$instance = new RuleSetVersion('V2_PROPORTIONAL', 1);
  } catch ($p) {
    var reason = $p;
    RuleSetVersion$static_init_state = 2;
    staticInitializationFailure(reason);
  }
}
var RuleSetVersion$V1_CLASSIC$instance;
var RuleSetVersion$V2_PROPORTIONAL$instance;
function RuleSetVersion$V1_CLASSIC$getInstance() {
  RuleSetVersion$static_init();
  return RuleSetVersion$V1_CLASSIC$instance;
}
function RuleSetVersion$V2_PROPORTIONAL$getInstance() {
  RuleSetVersion$static_init();
  return RuleSetVersion$V2_PROPORTIONAL$instance;
}
var ValidationRules$QuestionValidationResult$Valid$instance;
function ValidationRules$QuestionValidationResult$Valid$getInstance() {
  if (ValidationRules$QuestionValidationResult$Valid$instance === VOID)
    new ValidationRules$QuestionValidationResult$Valid();
  return ValidationRules$QuestionValidationResult$Valid$instance;
}
var ValidationRules$AnswerValidationResult$Valid$instance;
function ValidationRules$AnswerValidationResult$Valid$getInstance() {
  if (ValidationRules$AnswerValidationResult$Valid$instance === VOID)
    new ValidationRules$AnswerValidationResult$Valid();
  return ValidationRules$AnswerValidationResult$Valid$instance;
}
var ValidationRules$instance;
function DetectiveGameEngine$setupAnsweringPhase($this) {
  var playerIds = toList_0($this._players_1.get_keys_wop4xp_k$());
  var tmp0_elvis_lhs = $this.assignmentSolver_1.solve_tcjccg_k$(playerIds, $this.random_1);
  var tmp;
  if (tmp0_elvis_lhs == null) {
    throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Failed to find valid assignment for ' + playerIds.get_size_woubt6_k$() + ' players');
  } else {
    tmp = tmp0_elvis_lhs;
  }
  var rawAssignments = tmp;
  $this.cachedRawAssignments_1 = rawAssignments;
  var _iterator__ex2g4s = rawAssignments.iterator_jk1svi_k$();
  while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var ra = _iterator__ex2g4s.next_20eer_k$();
    var tmp0 = $this._assignedAnswererToAuthor_1;
    var tmp2 = ra.answererId_1;
    // Inline function 'kotlin.collections.set' call
    var value = ra.authorId_1;
    tmp0.put_4fpzoq_k$(tmp2, value);
  }
  $this.phase_1 = GamePhase$ANSWERING$getInstance();
}
function DetectiveGameEngine$assembleAndDistributePackages($this) {
  var tmp0_elvis_lhs = $this.cachedRawAssignments_1;
  var tmp;
  if (tmp0_elvis_lhs == null) {
    throw IllegalStateException.new_kotlin_IllegalStateException_w47ei6_k$('Cached assignments missing during package distribution');
  } else {
    tmp = tmp0_elvis_lhs;
  }
  var rawAssignments = tmp;
  var _iterator__ex2g4s = rawAssignments.iterator_jk1svi_k$();
  while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var ra = _iterator__ex2g4s.next_20eer_k$();
    // Inline function 'kotlin.collections.filter' call
    var tmp0 = $this._questions_1;
    // Inline function 'kotlin.collections.filterTo' call
    var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    var _iterator__ex2g4s_0 = tmp0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s_0.next_20eer_k$();
      if (element.authorId_1 === ra.authorId_1) {
        destination.add_utx5q5_k$(element);
      }
    }
    // Inline function 'kotlin.collections.map' call
    // Inline function 'kotlin.collections.mapTo' call
    var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(destination, 10));
    var _iterator__ex2g4s_1 = destination.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
      var item = _iterator__ex2g4s_1.next_20eer_k$();
      var tmp$ret$5 = item.id_1;
      destination_0.add_utx5q5_k$(tmp$ret$5);
    }
    var qIds = destination_0;
    var pkg = new QuestionPackage(ra.packageId_1, ra.authorId_1, ra.answererId_1, qIds, ra.get_recipientIds_pgdl48_k$());
    $this._packages_1.add_utx5q5_k$(pkg);
  }
  $this.phase_1 = GamePhase$DISTRIBUTION$getInstance();
  DetectiveGameEngine$generateJokerDatabase($this);
  $this.phase_1 = GamePhase$INVESTIGATION$getInstance();
  DetectiveGameEngine$startRound($this, GameRound$ROUND_1$getInstance());
}
function DetectiveGameEngine$generateJokerDatabase($this) {
  // Inline function 'kotlin.collections.map' call
  var this_0 = $this._questions_1;
  // Inline function 'kotlin.collections.mapTo' call
  var destination = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_0, 10));
  var _iterator__ex2g4s = this_0.iterator_jk1svi_k$();
  while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
    var item = _iterator__ex2g4s.next_20eer_k$();
    var tmp0_safe_receiver = $this._players_1.get_wei43m_k$(item.authorId_1);
    var tmp1_elvis_lhs = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.nickname_1;
    var authorNick = tmp1_elvis_lhs == null ? item.authorId_1 : tmp1_elvis_lhs;
    var tmp$ret$2 = new JokerCompleteDatabase$QuestionSummary(item.id_1, item.authorId_1, authorNick, item.text_1);
    destination.add_utx5q5_k$(tmp$ret$2);
  }
  var qSummaries = destination;
  // Inline function 'kotlin.collections.map' call
  var this_1 = $this._answers_1;
  // Inline function 'kotlin.collections.mapTo' call
  var destination_0 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_1, 10));
  var _iterator__ex2g4s_0 = this_1.iterator_jk1svi_k$();
  while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
    var item_0 = _iterator__ex2g4s_0.next_20eer_k$();
    var tmp0_safe_receiver_0 = $this._players_1.get_wei43m_k$(item_0.answererId_1);
    var tmp1_elvis_lhs_0 = tmp0_safe_receiver_0 == null ? null : tmp0_safe_receiver_0.nickname_1;
    var ansNick = tmp1_elvis_lhs_0 == null ? item_0.answererId_1 : tmp1_elvis_lhs_0;
    var tmp$ret$5 = new JokerCompleteDatabase$AnswerSummary(item_0.id_1, item_0.questionId_1, item_0.answererId_1, ansNick, item_0.text_1);
    destination_0.add_utx5q5_k$(tmp$ret$5);
  }
  var aSummaries = destination_0;
  // Inline function 'kotlin.collections.map' call
  var this_2 = $this._packages_1;
  // Inline function 'kotlin.collections.mapTo' call
  var destination_1 = ArrayList.new_kotlin_collections_ArrayList_tdd6ob_k$(collectionSizeOrDefault(this_2, 10));
  var _iterator__ex2g4s_1 = this_2.iterator_jk1svi_k$();
  while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
    var item_1 = _iterator__ex2g4s_1.next_20eer_k$();
    var tmp0_safe_receiver_1 = $this._players_1.get_wei43m_k$(item_1.authorId_1);
    var tmp1_elvis_lhs_1 = tmp0_safe_receiver_1 == null ? null : tmp0_safe_receiver_1.nickname_1;
    var authorNick_0 = tmp1_elvis_lhs_1 == null ? item_1.authorId_1 : tmp1_elvis_lhs_1;
    var tmp2_safe_receiver = $this._players_1.get_wei43m_k$(item_1.answererId_1);
    var tmp3_elvis_lhs = tmp2_safe_receiver == null ? null : tmp2_safe_receiver.nickname_1;
    var ansNick_0 = tmp3_elvis_lhs == null ? item_1.answererId_1 : tmp3_elvis_lhs;
    // Inline function 'kotlin.collections.mapNotNull' call
    var tmp0 = item_1.questionIds_1;
    // Inline function 'kotlin.collections.mapNotNullTo' call
    var destination_2 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.forEach' call
    var _iterator__ex2g4s_2 = tmp0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s_2.next_20eer_k$();
      // Inline function 'kotlin.collections.find' call
      var tmp0_0 = $this._questions_1;
      var tmp$ret$15;
      $l$block: {
        // Inline function 'kotlin.collections.firstOrNull' call
        var _iterator__ex2g4s_3 = tmp0_0.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
          var element_0 = _iterator__ex2g4s_3.next_20eer_k$();
          if (element_0.id_1 === element) {
            tmp$ret$15 = element_0;
            break $l$block;
          }
        }
        tmp$ret$15 = null;
      }
      var tmp0_safe_receiver_2 = tmp$ret$15;
      var tmp0_safe_receiver_3 = tmp0_safe_receiver_2 == null ? null : tmp0_safe_receiver_2.text_1;
      if (tmp0_safe_receiver_3 == null)
        null;
      else {
        // Inline function 'kotlin.let' call
        destination_2.add_utx5q5_k$(tmp0_safe_receiver_3);
      }
    }
    var qTexts = destination_2;
    // Inline function 'kotlin.collections.mapNotNull' call
    var tmp0_1 = item_1.questionIds_1;
    // Inline function 'kotlin.collections.mapNotNullTo' call
    var destination_3 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
    // Inline function 'kotlin.collections.forEach' call
    var _iterator__ex2g4s_4 = tmp0_1.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_4.hasNext_bitz1p_k$()) {
      var element_1 = _iterator__ex2g4s_4.next_20eer_k$();
      // Inline function 'kotlin.collections.find' call
      var tmp0_2 = $this._answers_1;
      var tmp$ret$25;
      $l$block_0: {
        // Inline function 'kotlin.collections.firstOrNull' call
        var _iterator__ex2g4s_5 = tmp0_2.iterator_jk1svi_k$();
        while (_iterator__ex2g4s_5.hasNext_bitz1p_k$()) {
          var element_2 = _iterator__ex2g4s_5.next_20eer_k$();
          if (element_2.questionId_1 === element_1) {
            tmp$ret$25 = element_2;
            break $l$block_0;
          }
        }
        tmp$ret$25 = null;
      }
      var tmp0_safe_receiver_4 = tmp$ret$25;
      var tmp0_safe_receiver_5 = tmp0_safe_receiver_4 == null ? null : tmp0_safe_receiver_4.text_1;
      if (tmp0_safe_receiver_5 == null)
        null;
      else {
        // Inline function 'kotlin.let' call
        destination_3.add_utx5q5_k$(tmp0_safe_receiver_5);
      }
    }
    var aTexts = destination_3;
    var tmp$ret$8 = new JokerCompleteDatabase$PackageSummary(item_1.id_1, item_1.authorId_1, authorNick_0, item_1.answererId_1, ansNick_0, item_1.recipientIds_1, qTexts, aTexts);
    destination_1.add_utx5q5_k$(tmp$ret$8);
  }
  var pSummaries = destination_1;
  $this._jokerCompleteDatabase_1 = new JokerCompleteDatabase(qSummaries, aSummaries, pSummaries);
}
function DetectiveGameEngine$startRound($this, round) {
  $this.currentRound_1 = round;
  $this.roundStartMark_1 = new TimeSource$Monotonic$ValueTimeMark(TimeSource$Monotonic$instance.markNow_ns2ype_k$());
  var durationMinutes = imul_0($this.originalPlayerCount_1, 5);
  var durationMillis = multiply(numberToLong(imul_0(durationMinutes, 60)), 1000n);
  var now = Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$();
  $this.roundState_1 = new RoundState(round, $this.originalPlayerCount_1, durationMinutes, durationMillis, now, add(now, durationMillis), false);
}
function DetectiveGameEngine$revealHeldPackageForEliminatedDetective($this, playerId) {
  // Inline function 'kotlin.collections.find' call
  var tmp0 = $this._packages_1;
  var tmp$ret$1;
  $l$block: {
    // Inline function 'kotlin.collections.firstOrNull' call
    var _iterator__ex2g4s = tmp0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
      var element = _iterator__ex2g4s.next_20eer_k$();
      if (element.recipientIds_1.contains_aljjnj_k$(playerId)) {
        tmp$ret$1 = element;
        break $l$block;
      }
    }
    tmp$ret$1 = null;
  }
  var tmp0_elvis_lhs = tmp$ret$1;
  var tmp;
  if (tmp0_elvis_lhs == null) {
    return Unit$instance;
  } else {
    tmp = tmp0_elvis_lhs;
  }
  var heldPkg = tmp;
  var tmp0_0 = $this._publiclyRevealedPackages_1;
  var tmp$ret$3;
  $l$block_1: {
    // Inline function 'kotlin.collections.any' call
    var tmp_0;
    if (isInterface(tmp0_0, Collection)) {
      tmp_0 = tmp0_0.isEmpty_y1axqb_k$();
    } else {
      tmp_0 = false;
    }
    if (tmp_0) {
      tmp$ret$3 = false;
      break $l$block_1;
    }
    var _iterator__ex2g4s_0 = tmp0_0.iterator_jk1svi_k$();
    while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
      var element_0 = _iterator__ex2g4s_0.next_20eer_k$();
      if (element_0.packageId_1 === heldPkg.id_1) {
        tmp$ret$3 = true;
        break $l$block_1;
      }
    }
    tmp$ret$3 = false;
  }
  if (tmp$ret$3) {
    return Unit$instance;
  }
  var tmp1_safe_receiver = $this._players_1.get_wei43m_k$(playerId);
  var tmp2_elvis_lhs = tmp1_safe_receiver == null ? null : tmp1_safe_receiver.nickname_1;
  var victimNick = tmp2_elvis_lhs == null ? playerId : tmp2_elvis_lhs;
  var tmp3_safe_receiver = $this._players_1.get_wei43m_k$(heldPkg.authorId_1);
  var tmp4_elvis_lhs = tmp3_safe_receiver == null ? null : tmp3_safe_receiver.nickname_1;
  var authorNick = tmp4_elvis_lhs == null ? heldPkg.authorId_1 : tmp4_elvis_lhs;
  var tmp5_safe_receiver = $this._players_1.get_wei43m_k$(heldPkg.answererId_1);
  var tmp6_elvis_lhs = tmp5_safe_receiver == null ? null : tmp5_safe_receiver.nickname_1;
  var ansNick = tmp6_elvis_lhs == null ? heldPkg.answererId_1 : tmp6_elvis_lhs;
  // Inline function 'kotlin.collections.mapNotNull' call
  var tmp0_1 = heldPkg.questionIds_1;
  // Inline function 'kotlin.collections.mapNotNullTo' call
  var destination = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
  // Inline function 'kotlin.collections.forEach' call
  var _iterator__ex2g4s_1 = tmp0_1.iterator_jk1svi_k$();
  while (_iterator__ex2g4s_1.hasNext_bitz1p_k$()) {
    var element_1 = _iterator__ex2g4s_1.next_20eer_k$();
    // Inline function 'kotlin.collections.find' call
    var tmp0_2 = $this._questions_1;
    var tmp$ret$11;
    $l$block_2: {
      // Inline function 'kotlin.collections.firstOrNull' call
      var _iterator__ex2g4s_2 = tmp0_2.iterator_jk1svi_k$();
      while (_iterator__ex2g4s_2.hasNext_bitz1p_k$()) {
        var element_2 = _iterator__ex2g4s_2.next_20eer_k$();
        if (element_2.id_1 === element_1) {
          tmp$ret$11 = element_2;
          break $l$block_2;
        }
      }
      tmp$ret$11 = null;
    }
    var tmp0_safe_receiver = tmp$ret$11;
    var tmp0_safe_receiver_0 = tmp0_safe_receiver == null ? null : tmp0_safe_receiver.text_1;
    if (tmp0_safe_receiver_0 == null)
      null;
    else {
      // Inline function 'kotlin.let' call
      destination.add_utx5q5_k$(tmp0_safe_receiver_0);
    }
  }
  var qTexts = destination;
  // Inline function 'kotlin.collections.mapNotNull' call
  var tmp0_3 = heldPkg.questionIds_1;
  // Inline function 'kotlin.collections.mapNotNullTo' call
  var destination_0 = ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$();
  // Inline function 'kotlin.collections.forEach' call
  var _iterator__ex2g4s_3 = tmp0_3.iterator_jk1svi_k$();
  while (_iterator__ex2g4s_3.hasNext_bitz1p_k$()) {
    var element_3 = _iterator__ex2g4s_3.next_20eer_k$();
    // Inline function 'kotlin.collections.find' call
    var tmp0_4 = $this._answers_1;
    var tmp$ret$21;
    $l$block_3: {
      // Inline function 'kotlin.collections.firstOrNull' call
      var _iterator__ex2g4s_4 = tmp0_4.iterator_jk1svi_k$();
      while (_iterator__ex2g4s_4.hasNext_bitz1p_k$()) {
        var element_4 = _iterator__ex2g4s_4.next_20eer_k$();
        if (element_4.questionId_1 === element_3) {
          tmp$ret$21 = element_4;
          break $l$block_3;
        }
      }
      tmp$ret$21 = null;
    }
    var tmp0_safe_receiver_1 = tmp$ret$21;
    var tmp0_safe_receiver_2 = tmp0_safe_receiver_1 == null ? null : tmp0_safe_receiver_1.text_1;
    if (tmp0_safe_receiver_2 == null)
      null;
    else {
      // Inline function 'kotlin.let' call
      destination_0.add_utx5q5_k$(tmp0_safe_receiver_2);
    }
  }
  var aTexts = destination_0;
  var revealed = new PublicRevealedPackage(heldPkg.id_1, playerId, victimNick, heldPkg.authorId_1, authorNick, heldPkg.answererId_1, ansNick, qTexts, aTexts, Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$());
  $this._publiclyRevealedPackages_1.add_utx5q5_k$(revealed);
}
var Lock$None$instance;
function LocalTable$noteRoundChange($this, eliminated) {
  var tmp0_elvis_lhs = $this.engine_1.roundState_1;
  var tmp;
  if (tmp0_elvis_lhs == null) {
    return Unit$instance;
  } else {
    tmp = tmp0_elvis_lhs;
  }
  var round = tmp;
  var name = $this.engine_1.currentRound_1.name_1;
  if (name === $this.lastRoundName_1 && eliminated.isEmpty_y1axqb_k$())
    return Unit$instance;
  $this.lastRoundName_1 = name;
  $this.pending_1.add_utx5q5_k$(new ServerPacket$RoundAdvanced(LocalTable$messageId($this), LocalTable$now($this), round, eliminated));
}
function LocalTable$messageId($this) {
  $this.counter_1 = $this.counter_1 + 1 | 0;
  return 'local-' + $this.counter_1;
}
function LocalTable$now($this) {
  return Clock$System$instance.now_2cba_k$().toEpochMilliseconds_82cfls_k$();
}
var Json$instance;
function Json$writeValue($this, out, value) {
  if (value == null)
    out.append_22ad7x_k$('null');
  else {
    if (typeof value === 'string') {
      Json$writeString($this, out, value);
    } else {
      if (typeof value === 'boolean')
        out.append_22ad7x_k$(value ? 'true' : 'false');
      else {
        var tmp;
        var tmp_0;
        if (typeof value === 'number') {
          tmp_0 = true;
        } else {
          tmp_0 = typeof value === 'bigint';
        }
        if (tmp_0) {
          tmp = true;
        } else {
          var tmp_1;
          if (typeof value === 'number') {
            tmp_1 = true;
          } else {
            tmp_1 = typeof value === 'number';
          }
          tmp = tmp_1;
        }
        if (tmp)
          out.append_22ad7x_k$(toString_1(value));
        else {
          if (typeof value === 'number')
            out.append_22ad7x_k$(isFinite(value) ? value.toString() : 'null');
          else {
            if (typeof value === 'number')
              out.append_22ad7x_k$(isFinite_0(value) ? value.toString() : 'null');
            else {
              if (isInterface(value, KtMap)) {
                out.append_t84oo1_k$(Char$__init__impl__fq95zl(123));
                var first = true;
                // Inline function 'kotlin.collections.iterator' call
                var _iterator__ex2g4s = value.get_entries_p20ztl_k$().iterator_jk1svi_k$();
                while (_iterator__ex2g4s.hasNext_bitz1p_k$()) {
                  var _destruct__k2r9zo = _iterator__ex2g4s.next_20eer_k$();
                  // Inline function 'kotlin.collections.component1' call
                  var k = _destruct__k2r9zo.get_key_18j28a_k$();
                  // Inline function 'kotlin.collections.component2' call
                  var v = _destruct__k2r9zo.get_value_j01efc_k$();
                  if (!first) {
                    out.append_t84oo1_k$(Char$__init__impl__fq95zl(44));
                  }
                  first = false;
                  Json$writeString($this, out, toString_0(k));
                  out.append_t84oo1_k$(Char$__init__impl__fq95zl(58));
                  Json$writeValue($this, out, v);
                }
                out.append_t84oo1_k$(Char$__init__impl__fq95zl(125));
              } else {
                if (isInterface(value, Iterable)) {
                  out.append_t84oo1_k$(Char$__init__impl__fq95zl(91));
                  var first_0 = true;
                  var _iterator__ex2g4s_0 = value.iterator_jk1svi_k$();
                  while (_iterator__ex2g4s_0.hasNext_bitz1p_k$()) {
                    var item = _iterator__ex2g4s_0.next_20eer_k$();
                    if (!first_0) {
                      out.append_t84oo1_k$(Char$__init__impl__fq95zl(44));
                    }
                    first_0 = false;
                    Json$writeValue($this, out, item);
                  }
                  out.append_t84oo1_k$(Char$__init__impl__fq95zl(93));
                } else {
                  if (isArray(value)) {
                    out.append_t84oo1_k$(Char$__init__impl__fq95zl(91));
                    // Inline function 'kotlin.collections.forEachIndexed' call
                    var index = 0;
                    var inductionVariable = 0;
                    var last = value.length;
                    while (inductionVariable < last) {
                      var item_0 = value[inductionVariable];
                      inductionVariable = inductionVariable + 1 | 0;
                      var _unary__edvuaz = index;
                      index = _unary__edvuaz + 1 | 0;
                      if (_unary__edvuaz > 0) {
                        out.append_t84oo1_k$(Char$__init__impl__fq95zl(44));
                      }
                      Json$writeValue(Json$instance, out, item_0);
                    }
                    out.append_t84oo1_k$(Char$__init__impl__fq95zl(93));
                  } else {
                    throw IllegalArgumentException.new_kotlin_IllegalArgumentException_sfqr8_k$('Cannot encode this value as JSON');
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}
function Json$writeString($this, out, value) {
  out.append_t84oo1_k$(Char$__init__impl__fq95zl(34));
  var inductionVariable = 0;
  var last = value.length;
  while (inductionVariable < last) {
    var ch = charCodeAt(value, inductionVariable);
    inductionVariable = inductionVariable + 1 | 0;
    if (ch === Char$__init__impl__fq95zl(34))
      out.append_22ad7x_k$('\\"');
    else if (ch === Char$__init__impl__fq95zl(92))
      out.append_22ad7x_k$('\\\\');
    else if (ch === Char$__init__impl__fq95zl(10))
      out.append_22ad7x_k$('\\n');
    else if (ch === Char$__init__impl__fq95zl(13))
      out.append_22ad7x_k$('\\r');
    else if (ch === Char$__init__impl__fq95zl(9))
      out.append_22ad7x_k$('\\t');
    else if (ch === Char$__init__impl__fq95zl(8))
      out.append_22ad7x_k$('\\b');
    else if (ch === Char$__init__impl__fq95zl(12))
      out.append_22ad7x_k$('\\f');
    else if (Char$compareTo_impl_dm7mnv(ch, Char$__init__impl__fq95zl(32)) < 0) {
      var tmp = out.append_22ad7x_k$('\\u');
      // Inline function 'kotlin.code' call
      var tmp$ret$0 = Char$toInt_impl_972ymf(ch);
      tmp.append_22ad7x_k$(padStart(toString_2(tmp$ret$0, 16), 4, Char$__init__impl__fq95zl(48)));
    } else
      out.append_t84oo1_k$(ch);
  }
  out.append_t84oo1_k$(Char$__init__impl__fq95zl(34));
}
//region block: post-declaration
initMetadataForInterface(CharSequence, 'CharSequence');
initMetadataForClass(Number_0, 'Number');
initMetadataForClass(Exception, 'Exception', Exception.new_kotlin_Exception_f32mds_k$);
initMetadataForClass(RuntimeException, 'RuntimeException', RuntimeException.new_kotlin_RuntimeException_29f9zq_k$);
initMetadataForClass(UnsupportedOperationException, 'UnsupportedOperationException', UnsupportedOperationException.new_kotlin_UnsupportedOperationException_cv3bvm_k$);
initMetadataForClass(IllegalArgumentException, 'IllegalArgumentException', IllegalArgumentException.new_kotlin_IllegalArgumentException_pv5o3f_k$);
initMetadataForClass(NoSuchElementException, 'NoSuchElementException', NoSuchElementException.new_kotlin_NoSuchElementException_wy3d4q_k$);
initMetadataForClass(IndexOutOfBoundsException, 'IndexOutOfBoundsException', IndexOutOfBoundsException.new_kotlin_IndexOutOfBoundsException_cc7xqw_k$);
initMetadataForClass(IllegalStateException, 'IllegalStateException', IllegalStateException.new_kotlin_IllegalStateException_1wtnp1_k$);
initMetadataForClass(ConcurrentModificationException, 'ConcurrentModificationException', ConcurrentModificationException.new_kotlin_ConcurrentModificationException_fy07nh_k$);
initMetadataForClass(ArithmeticException, 'ArithmeticException', ArithmeticException.new_kotlin_ArithmeticException_t7nj4q_k$);
initMetadataForClass(Error_0, 'Error', Error_0.new_kotlin_Error_8ce653_k$);
initMetadataForClass(NoClassDefFoundError, 'NoClassDefFoundError');
initMetadataForClass(ExceptionInInitializerError, 'ExceptionInInitializerError');
initMetadataForClass(NullPointerException, 'NullPointerException', NullPointerException.new_kotlin_NullPointerException_q6jd54_k$);
initMetadataForClass(ClassCastException, 'ClassCastException', ClassCastException.new_kotlin_ClassCastException_zhuhe1_k$);
initMetadataForCompanion(Char$Companion);
initMetadataForClass(Char, 'Char');
initMetadataForInterface(Iterable, 'Iterable');
initMetadataForInterface(Collection, 'Collection', VOID, VOID, [Iterable]);
initMetadataForInterface(KtSet, 'Set', VOID, VOID, [Collection]);
initMetadataForInterface(KtList, 'List', VOID, VOID, [Collection]);
initMetadataForInterface(Map$Entry, 'Entry');
initMetadataForInterface(KtMap, 'Map');
initMetadataForCompanion(Enum$Companion);
initMetadataForClass(Enum, 'Enum');
initMetadataForClass(Long, 'Long');
initMetadataForInterface(FunctionAdapter, 'FunctionAdapter');
initMetadataForClass(ToStringTableEntry, 'ToStringTableEntry');
initMetadataForInterface(Comparator, 'Comparator');
initMetadataForObject(Unit, 'Unit');
initMetadataForClass(AbstractCollection, 'AbstractCollection', VOID, VOID, [Collection]);
initMetadataForClass(AbstractMutableCollection, 'AbstractMutableCollection', VOID, VOID, [Collection, Iterable]);
initMetadataForClass(AbstractMutableList$IteratorImpl, 'IteratorImpl');
initMetadataForClass(AbstractMutableList$ListIteratorImpl, 'ListIteratorImpl');
initMetadataForClass(AbstractMutableList, 'AbstractMutableList', VOID, VOID, [KtList, Collection, Iterable]);
initMetadataForClass(AbstractMutableList$SubList, 'SubList');
initMetadataForClass(AbstractMap, 'AbstractMap', VOID, VOID, [KtMap]);
initMetadataForClass(AbstractMutableMap, 'AbstractMutableMap', VOID, VOID, [KtMap]);
initMetadataForClass(AbstractMutableSet, 'AbstractMutableSet', VOID, VOID, [KtSet, Collection, Iterable]);
initMetadataForCompanion(ArrayList$Companion);
initMetadataForClass(ArrayList, 'ArrayList', ArrayList.new_kotlin_collections_ArrayList_ony0vx_k$, VOID, [KtList, Collection, Iterable]);
initMetadataForClass(HashMap, 'HashMap', HashMap.new_kotlin_collections_HashMap_2a5kxx_k$, VOID, [KtMap]);
initMetadataForClass(HashMapKeys, 'HashMapKeys', VOID, VOID, [KtSet, Collection, Iterable]);
initMetadataForClass(HashMapValues, 'HashMapValues', VOID, VOID, [Collection, Iterable]);
initMetadataForClass(HashMapEntrySetBase, 'HashMapEntrySetBase', VOID, VOID, [KtSet, Collection, Iterable]);
initMetadataForClass(HashMapEntrySet, 'HashMapEntrySet');
initMetadataForClass(HashMapKeysDefault$iterator$1);
initMetadataForClass(HashMapKeysDefault, 'HashMapKeysDefault');
initMetadataForClass(HashMapValuesDefault$iterator$1);
initMetadataForClass(HashMapValuesDefault, 'HashMapValuesDefault');
initMetadataForClass(HashSet, 'HashSet', HashSet.new_kotlin_collections_HashSet_ovxcsm_k$, VOID, [KtSet, Collection, Iterable]);
initMetadataForCompanion(InternalHashMap$Companion);
initMetadataForClass(InternalHashMap$Itr, 'Itr');
initMetadataForClass(InternalHashMap$KeysItr, 'KeysItr');
initMetadataForClass(InternalHashMap$ValuesItr, 'ValuesItr');
initMetadataForClass(InternalHashMap$EntriesItr, 'EntriesItr');
initMetadataForClass(InternalHashMap$EntryRef, 'EntryRef', VOID, VOID, [Map$Entry]);
initMetadataForInterface(InternalMap, 'InternalMap');
protoOf(InternalHashMap).containsAllEntries_5fw10l_k$ = containsAllEntries;
initMetadataForClass(InternalHashMap, 'InternalHashMap', InternalHashMap.new_kotlin_collections_InternalHashMap_iefrky_k$, VOID, [InternalMap]);
initMetadataForClass(LinkedHashMap, 'LinkedHashMap', LinkedHashMap.new_kotlin_collections_LinkedHashMap_ga0any_k$, VOID, [KtMap]);
initMetadataForClass(LinkedHashSet, 'LinkedHashSet', LinkedHashSet.new_kotlin_collections_LinkedHashSet_ahyf7j_k$, VOID, [KtSet, Collection, Iterable]);
initMetadataForClass(NoWhenBranchMatchedException, 'NoWhenBranchMatchedException', NoWhenBranchMatchedException.new_kotlin_NoWhenBranchMatchedException_9ooqm1_k$);
initMetadataForClass(AssertionError, 'AssertionError', AssertionError.new_kotlin_AssertionError_h2eae3_k$);
initMetadataForInterface(KClass, 'KClass');
initMetadataForClass(KClassImpl, 'KClassImpl', VOID, VOID, [KClass]);
initMetadataForObject(NothingKClassImpl, 'NothingKClassImpl');
initMetadataForClass(PrimitiveKClassImpl, 'PrimitiveKClassImpl');
initMetadataForClass(SimpleKClassImpl, 'SimpleKClassImpl');
initMetadataForObject(PrimitiveClasses, 'PrimitiveClasses');
initMetadataForClass(StringBuilder, 'StringBuilder', StringBuilder.new_kotlin_text_StringBuilder_u46mrb_k$, VOID, [CharSequence]);
initMetadataForClass(sam$kotlin_Comparator$0, 'sam$kotlin_Comparator$0', VOID, VOID, [Comparator, FunctionAdapter]);
initMetadataForClass(DurationUnit, 'DurationUnit');
initMetadataForObject(MonotonicTimeSource, 'MonotonicTimeSource');
initMetadataForClass(HrTimeSource$Reading, 'Reading');
initMetadataForClass(HrTimeSource, 'HrTimeSource');
initMetadataForClass(PerformanceTimeSource, 'PerformanceTimeSource');
initMetadataForObject(DateNowTimeSource, 'DateNowTimeSource');
initMetadataForClass(AbstractList$IteratorImpl, 'IteratorImpl');
initMetadataForCompanion(AbstractList$Companion);
initMetadataForClass(AbstractList, 'AbstractList', VOID, VOID, [KtList]);
initMetadataForClass(AbstractMap$keys$1$iterator$1);
initMetadataForCompanion(AbstractMap$Companion);
initMetadataForClass(AbstractSet, 'AbstractSet', VOID, VOID, [KtSet]);
initMetadataForClass(AbstractMap$keys$1);
initMetadataForCompanion(AbstractSet$Companion);
initMetadataForObject(EmptyIterator, 'EmptyIterator');
initMetadataForObject(EmptyList, 'EmptyList', VOID, VOID, [KtList]);
initMetadataForObject(EmptyMap, 'EmptyMap', VOID, VOID, [KtMap]);
initMetadataForClass(IntIterator, 'IntIterator');
initMetadataForObject(EmptySet, 'EmptySet', VOID, VOID, [KtSet]);
initMetadataForClass(EnumEntriesList, 'EnumEntriesList', VOID, VOID, [KtList]);
initMetadataForClass(Random, 'Random');
initMetadataForObject(Random$Default, 'Default');
initMetadataForCompanion(XorWowRandom$Companion);
initMetadataForClass(XorWowRandom, 'XorWowRandom');
initMetadataForCompanion(IntRange$Companion);
initMetadataForClass(IntProgression, 'IntProgression', VOID, VOID, [Iterable]);
initMetadataForClass(IntRange, 'IntRange');
initMetadataForClass(IntProgressionIterator, 'IntProgressionIterator');
initMetadataForCompanion(IntProgression$Companion);
initMetadataForObject(Clock$System, 'System');
initMetadataForCompanion(Duration$Companion);
initMetadataForClass(Duration, 'Duration');
initMetadataForCompanion(Instant$Companion);
initMetadataForClass(Instant, 'Instant');
initMetadataForCompanion(UnboundLocalDateTime$Companion);
initMetadataForClass(UnboundLocalDateTime, 'UnboundLocalDateTime');
initMetadataForInterface(ComparableTimeMark, 'ComparableTimeMark');
protoOf(TimeSource$Monotonic$ValueTimeMark).compareTo_9t8y3r_k$ = compareTo;
initMetadataForClass(TimeSource$Monotonic$ValueTimeMark, 'ValueTimeMark', VOID, VOID, [ComparableTimeMark]);
initMetadataForObject(TimeSource$Monotonic, 'Monotonic');
initMetadataForCompanion(Result$Companion);
initMetadataForClass(Result$Failure, 'Failure');
initMetadataForClass(Result, 'Result');
initMetadataForClass(Pair, 'Pair');
initMetadataForClass(GamePhase, 'GamePhase');
initMetadataForClass(GameRound, 'GameRound');
initMetadataForClass(PlayerRole, 'PlayerRole');
initMetadataForClass(EliminationReason, 'EliminationReason');
initMetadataForClass(ChallengeType, 'ChallengeType');
initMetadataForClass(JokerStatus, 'JokerStatus');
initMetadataForClass(GameWinnerType, 'GameWinnerType');
initMetadataForClass(WillStatus, 'WillStatus');
initMetadataForClass(WillType, 'WillType');
initMetadataForClass(WillRecord, 'WillRecord');
initMetadataForClass(Player, 'Player');
initMetadataForClass(Question, 'Question');
initMetadataForClass(Answer, 'Answer');
initMetadataForClass(QuestionPackage, 'QuestionPackage');
initMetadataForClass(RoundState, 'RoundState', RoundState);
initMetadataForCompanion(PlayerProgress$Companion);
initMetadataForClass(PlayerProgress, 'PlayerProgress');
initMetadataForClass(GuessValidationResult, 'GuessValidationResult');
initMetadataForClass(GuessValidationResult$Correct, 'Correct');
initMetadataForClass(GuessValidationResult$Incorrect, 'Incorrect');
initMetadataForClass(GuessValidationResult$AlreadySolved, 'AlreadySolved');
initMetadataForObject(GuessValidationResult$PlayerEliminated, 'PlayerEliminated');
initMetadataForClass(GuessValidationResult$InvalidSubmission, 'InvalidSubmission');
initMetadataForClass(JokerIdentificationResult, 'JokerIdentificationResult');
initMetadataForClass(JokerIdentificationResult$Correct, 'Correct');
initMetadataForClass(JokerIdentificationResult$IncorrectFirst, 'IncorrectFirst');
initMetadataForObject(JokerIdentificationResult$IncorrectSecondEliminated, 'IncorrectSecondEliminated');
initMetadataForClass(JokerIdentificationResult$InvalidSubmission, 'InvalidSubmission');
initMetadataForClass(PublicRevealedPackage, 'PublicRevealedPackage');
initMetadataForClass(JokerLetter, 'JokerLetter');
initMetadataForClass(JokerCompleteDatabase$QuestionSummary, 'QuestionSummary');
initMetadataForClass(JokerCompleteDatabase$AnswerSummary, 'AnswerSummary');
initMetadataForClass(JokerCompleteDatabase$PackageSummary, 'PackageSummary');
initMetadataForClass(JokerCompleteDatabase, 'JokerCompleteDatabase');
initMetadataForCompanion(ChatLog$Companion);
initMetadataForClass(ChatLog, 'ChatLog', ChatLog);
initMetadataForClass(ClientPackageDto, 'ClientPackageDto');
initMetadataForClass(AssignedQuestionDto, 'AssignedQuestionDto');
initMetadataForClass(MyQuestionDto, 'MyQuestionDto');
initMetadataForClass(MyAnswerDto, 'MyAnswerDto');
initMetadataForClass(PlayerSummaryDto, 'PlayerSummaryDto');
initMetadataForClass(JokerRevealDto, 'JokerRevealDto');
initMetadataForClass(PendingWillDto, 'PendingWillDto');
initMetadataForClass(WillRecordDto, 'WillRecordDto');
initMetadataForClass(ClientPlayerViewDto, 'ClientPlayerViewDto');
initMetadataForClass(ChatMessageDto, 'ChatMessageDto');
initMetadataForClass(ServerPacket, 'ServerPacket');
initMetadataForClass(ServerPacket$RoomJoined, 'RoomJoined');
initMetadataForClass(ServerPacket$StateSync, 'StateSync');
initMetadataForClass(ServerPacket$GuessResponse, 'GuessResponse');
initMetadataForClass(ServerPacket$JokerIdentificationResponse, 'JokerIdentificationResponse');
initMetadataForClass(ServerPacket$RoundAdvanced, 'RoundAdvanced');
initMetadataForClass(ServerPacket$PackageRevealed, 'PackageRevealed');
initMetadataForClass(ServerPacket$WillPublished, 'WillPublished');
initMetadataForClass(ServerPacket$ChatDelivered, 'ChatDelivered');
initMetadataForClass(ServerPacket$TypingDelivered, 'TypingDelivered');
initMetadataForClass(ServerPacket$Error, 'Error');
initMetadataForClass(ServerPacket$HeartbeatAck, 'HeartbeatAck');
initMetadataForObject(WireEncoding, 'WireEncoding');
initMetadataForClass(RawAssignment, 'RawAssignment');
initMetadataForClass(AssignmentSolver, 'AssignmentSolver', AssignmentSolver);
initMetadataForClass(MysteryValidator$CorrectAnswersForPlayer, 'CorrectAnswersForPlayer');
initMetadataForClass(MysteryValidator, 'MysteryValidator', MysteryValidator);
initMetadataForClass(RuleSetVersion, 'RuleSetVersion');
initMetadataForClass(ValidationRules$QuestionValidationResult, 'QuestionValidationResult');
initMetadataForObject(ValidationRules$QuestionValidationResult$Valid, 'Valid');
initMetadataForClass(ValidationRules$QuestionValidationResult$Error, 'Error');
initMetadataForClass(ValidationRules$AnswerValidationResult, 'AnswerValidationResult');
initMetadataForObject(ValidationRules$AnswerValidationResult$Valid, 'Valid');
initMetadataForClass(ValidationRules$AnswerValidationResult$Error, 'Error');
initMetadataForObject(ValidationRules, 'ValidationRules');
initMetadataForClass(DetectiveGameEngine, 'DetectiveGameEngine');
initMetadataForObject(Lock$None, 'None');
initMetadataForClass(LocalTable, 'LocalTable');
initMetadataForObject(Json, 'Json');
initMetadataForClass(Rulebook, 'Rulebook', Rulebook);
//endregion
//region block: init
Char$static_init_state = 1;
Enum$Companion$instance = new Enum$Companion();
properties_initialized_bitUtils_kt_i2bo3e = 1;
Unit$instance = new Unit();
ArrayList$static_init_state = 1;
InternalHashMap$Companion$instance = new InternalHashMap$Companion();
properties_initialized_PlatformRandom_kt_uibhw8 = 1;
properties_initialized_primitives_kt_jle18u = 1;
properties_initialized_stringJs_kt_nta8o4 = 1;
DurationUnit$static_init_state = 1;
DateNowTimeSource$instance = new DateNowTimeSource();
AbstractList$Companion$instance = new AbstractList$Companion();
AbstractMap$Companion$instance = new AbstractMap$Companion();
AbstractSet$Companion$instance = new AbstractSet$Companion();
EmptyIterator$instance = new EmptyIterator();
EmptyList$instance = new EmptyList();
EmptyMap$instance = new EmptyMap();
EmptySet$instance = new EmptySet();
EnumEntriesList$static_init_state = 1;
Random$static_init_state = 1;
XorWowRandom$static_init_state = 1;
IntRange$static_init_state = 1;
IntProgression$Companion$instance = new IntProgression$Companion();
Clock$System$instance = new Clock$System();
Duration$static_init_state = 1;
Instant$static_init_state = 1;
UnboundLocalDateTime$Companion$instance = new UnboundLocalDateTime$Companion();
properties_initialized_Instant_kt_xip69 = 1;
TimeSource$Monotonic$instance = new TimeSource$Monotonic();
Result$Companion$instance = new Result$Companion();
GamePhase$static_init_state = 1;
GameRound$static_init_state = 1;
PlayerRole$static_init_state = 1;
EliminationReason$static_init_state = 1;
ChallengeType$static_init_state = 1;
JokerStatus$static_init_state = 1;
GameWinnerType$static_init_state = 1;
WillStatus$static_init_state = 1;
WillType$static_init_state = 1;
PlayerProgress$static_init_state = 1;
ChatLog$Companion$instance = new ChatLog$Companion();
ChatLog$static_init_state = 1;
WireEncoding$instance = new WireEncoding();
RuleSetVersion$static_init_state = 1;
ValidationRules$instance = new ValidationRules();
Lock$None$instance = new Lock$None();
Json$instance = new Json();
//endregion
//region block: eager init
ONE = fromInt(1);
ToStringTable = makeToStringTable();
VOID = void 0;
//endregion
//region block: exports
export {
  LocalTable as LocalTable,
  Rulebook as Rulebook,
};
//endregion
