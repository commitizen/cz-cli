import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'chai';
import sinon from 'sinon';
import { randomUUID as uuidv4 } from 'node:crypto';

import {
  findNearestNodeModules,
  findPackageRoot,
  getParsedJsonFromFile,
  getParsedPackageJsonFromPath,
  isFunction,
  isInTest
} from '../../src/common/util';

describe('common util', function () {

  it('isFunction determines if a function is passed', function () {

    // Truthies
    expect(isFunction(function () {})).to.be.true;
    expect(isFunction(new Function())).to.be.true;

    // Falsies
    expect(isFunction(undefined)).to.be.false;
    expect(isFunction(null)).to.be.false;
    expect(isFunction(49)).to.be.false;
    expect(isFunction([])).to.be.false;
    expect(isFunction({})).to.be.false;
    expect(isFunction("asdf")).to.be.false;
    expect(isFunction(true)).to.be.false;
    expect(isFunction(false)).to.be.false;
    expect(isFunction(Symbol('test'))).to.be.false;

  });

  describe('getParsedJsonFromFile', function () {

    let dir;

    beforeEach(function () {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cz-util-'));
    });

    afterEach(function () {
      fs.rmSync(dir, { recursive: true, force: true });
    });

    it('parses the JSON contents of a file', function () {
      fs.writeFileSync(path.join(dir, 'thing.json'), JSON.stringify({ hello: 'world' }));
      expect(getParsedJsonFromFile(dir, 'thing.json')).to.deep.equal({ hello: 'world' });
    });

    it('logs and returns undefined when the file is missing', function () {
      const errorStub = sinon.stub(console, 'error');
      try {
        expect(getParsedJsonFromFile(dir, `${uuidv4()}.json`)).to.equal(undefined);
        expect(errorStub.calledOnce).to.equal(true);
      } finally {
        errorStub.restore();
      }
    });

    it('logs and returns undefined when the file is not valid JSON', function () {
      const errorStub = sinon.stub(console, 'error');
      try {
        fs.writeFileSync(path.join(dir, 'bad.json'), 'not json {');
        expect(getParsedJsonFromFile(dir, 'bad.json')).to.equal(undefined);
        expect(errorStub.calledOnce).to.equal(true);
      } finally {
        errorStub.restore();
      }
    });

    it('getParsedPackageJsonFromPath reads package.json from a directory', function () {
      fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'demo', version: '9.9.9' }));
      expect(getParsedPackageJsonFromPath(dir)).to.deep.equal({ name: 'demo', version: '9.9.9' });
    });
  });

  it('isInTest is true while the mocha "it" global is present', function () {
    expect(isInTest()).to.equal(true);
  });

  describe('directory finders', function () {
    let root;

    // root/
    //   package.json
    //   node_modules/
    //   a/
    //     b/
    //       index.js
    beforeEach(function () {
      root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cz-util-')));
      fs.writeFileSync(path.join(root, 'package.json'), '{}');
      fs.mkdirSync(path.join(root, 'node_modules'));
      fs.mkdirSync(path.join(root, 'a', 'b'), { recursive: true });
      fs.writeFileSync(path.join(root, 'a', 'b', 'index.js'), '');
    });

    afterEach(function () {
      fs.rmSync(root, { recursive: true, force: true });
    });

    it('findPackageRoot returns the starting directory when it has a package.json', function () {
      expect(findPackageRoot(root)).to.equal(root);
    });

    it('findPackageRoot walks up from a file to the nearest package.json', function () {
      expect(findPackageRoot(path.join(root, 'a', 'b', 'index.js'))).to.equal(root);
    });

    it('findPackageRoot throws when no package.json exists up to the filesystem root', function () {
      const existsSync = sinon.stub(fs, 'existsSync').returns(false);
      try {
        expect(() => findPackageRoot(path.join(root, 'a'))).to.throw(/package.json not found/);
      } finally {
        existsSync.restore();
      }
    });

    it('findNearestNodeModules returns node_modules in the starting directory', function () {
      expect(findNearestNodeModules(root)).to.equal('node_modules');
    });

    it('findNearestNodeModules walks up and returns a path relative to the start', function () {
      expect(findNearestNodeModules(path.join(root, 'a', 'b')))
        .to.equal(path.join('..', '..', 'node_modules'));
    });

    it('findNearestNodeModules defaults to the current working directory', function () {
      const cwd = sinon.stub(process, 'cwd').returns(path.join(root, 'a'));
      try {
        expect(findNearestNodeModules()).to.equal(path.join('..', 'node_modules'));
      } finally {
        cwd.restore();
      }
    });

    it('findNearestNodeModules returns undefined when there is no node_modules', function () {
      const existsSync = sinon.stub(fs, 'existsSync').returns(false);
      try {
        expect(findNearestNodeModules(root)).to.equal(undefined);
      } finally {
        existsSync.restore();
      }
    });
  });
});
