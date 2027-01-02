import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const manifest = require('./manifest.json');

const bindInvoker = `function craftInvokerFunction(humanName, argTypes, classType, cppInvokerFunc, cppTargetFunc) {
  if (argTypes.length < 2) throwBindingError("Invalid argument type list for " + humanName);
  const hasReceiver = argTypes[1] !== null && classType !== null;
  const parameterTypes = argTypes.slice(hasReceiver ? 1 : 2);
  const useDestructorStack = parameterTypes.some((type) => type.destructorFunction === undefined);
  const count = argTypes.length - 2;
  return createNamedFunction(humanName, function (...args) {
    if (args.length !== count) throwBindingError(humanName + " expected " + count + " arguments");
    const destructors = useDestructorStack ? [] : null;
    const params = hasReceiver ? [this, ...args] : args;
    const wired = parameterTypes.map((type, i) => type.toWireType(destructors, params[i]));
    const result = cppInvokerFunc(cppTargetFunc, ...wired);
    if (destructors) {
      runDestructors(destructors);
    } else {
      for (let i = 0; i < parameterTypes.length; i++) {
        const destroy = parameterTypes[i].destructorFunction;
        if (destroy !== null) destroy(wired[i]);
      }
    }
    if (argTypes[0].name !== "void") return argTypes[0].fromWireType(result);
  });
}`;

const bindMethodCaller = `function __emval_get_method_caller(argCount, argTypes) {
  const [returnType, ...parameterTypes] = __emval_lookupTypes(argCount, argTypes);
  return __emval_addMethodCaller(function (handle, name, destructors, pointer) {
    const args = parameterTypes.map((type) => {
      const value = type.readValueFromPointer(pointer);
      pointer += type.argPackAdvance;
      return value;
    });
    const result = handle[name](...args);
    for (let i = 0; i < parameterTypes.length; i++) {
      const type = parameterTypes[i];
      if (type.deleteObject) type.deleteObject(args[i]);
    }
    if (!returnType.isVoid) return returnType.toWireType(destructors, result);
  });
}`;

export function buildBrowserLoader() {
  const source = readFileSync(require.resolve(manifest.package));
  if (source.length !== manifest.bytes || createHash('sha256').update(source).digest('hex') !== manifest.sha256) {
    throw new Error('OpenCV.js does not match the pinned source');
  }

  // Replace the pinned Emscripten glue's dynamic invokers with ordinary
  // closures. Argument conversion and destructor handling stay in Embind.
  const loader = source.toString('utf8')
    .replace(/function createNamedFunction\(name,body\)\{.*?\}\s*(?=function extendError)/s,
      'function createNamedFunction(name,body){return Object.defineProperty(function(){return body.apply(this,arguments)},"name",{value:makeLegalFunctionName(name),configurable:true})}')
    .replace(/function makeDynCaller\(dynCall\)\{.*?\}(?=var fp;)/s,
      'function makeDynCaller(dynCall){return function(...args){return dynCall(rawFunction,...args)}}')
    .replace(/function craftInvokerFunction\(.*?\}(?=function heap32VectorToArray)/s, bindInvoker)
    .replace(/function __emval_get_method_caller\(.*?\}(?=function __emval_get_property)/s, bindMethodCaller);
  if (/\b(?:Function|eval)\s*\(|\bnew_\s*\(\s*Function\b/.test(loader)) {
    throw new Error('OpenCV.js still contains runtime code generation');
  }
  return '// Modified by Handover to replace Embind runtime code generation with static closures. See LICENSE.txt.\n' + loader;
}

export function readBrowserLoaderLicense() {
  return readFileSync(require.resolve(`${manifest.package}/LICENSE`), 'utf8');
}
