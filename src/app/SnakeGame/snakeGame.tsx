"use client"

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GAME_CONFIG } from './config';
import { CameraController } from './cameraController';
import { InputController } from './inputController';
import { GameManager } from './gameManager';
import DevOverlay from './DevLayover';
import { GameState, Difficulty, CameraState } from './types';

const SnakeGame = () => {
    const [showDevInfo, setShowDevInfo] = useState(false);
    const mountRef = useRef<HTMLDivElement>(null);
    const gameRef = useRef<GameState | null>(null);
    const [score, setScore] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [difficulty, setDifficulty] = useState<Difficulty>('medium');
    const [multiplier, setMultiplier] = useState(1);
    const animateRef = useRef<(time: number) => void>(null);

    useEffect(() => {
        if (!mountRef.current) return;

        // Scene setup
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x1a1a1a);

        // Lighting
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(10, 20, 10);
        scene.add(ambientLight, dirLight);

        // Camera setup
        const camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            50
        );
        camera.position.set(0, 8, 8);
        camera.lookAt(0, 0, 0);

        // Camera state initialization
        const cameraState: CameraState = {
            position: new THREE.Vector3(0, 8, 8),
            target: new THREE.Vector3(),
            idealOffset: new THREE.Vector3(0, 8, 8),
            currentOffset: new THREE.Vector3(0, 8, 8)
        };

        // Renderer setup
        const renderer = new THREE.WebGLRenderer({
            antialias: true,
            powerPreference: 'high-performance',
            stencil: false,
            depth: true
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        mountRef.current.appendChild(renderer.domElement);

        // Ground setup
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(40, 40, 1, 1),
            new THREE.MeshStandardMaterial({
                color: 0x228B22,
                metalness: 0.2,
                roughness: 0.8
            })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.5;
        ground.receiveShadow = true;
        scene.add(ground);

        // Grid helper
        const gridHelper = new THREE.GridHelper(40, 40, 0x444444, 0x222222);
        gridHelper.position.y = -0.4;
        scene.add(gridHelper);

        // Initial snake setup
        const headMesh = new THREE.Mesh(GAME_CONFIG.GEOMETRIES.snake, GAME_CONFIG.MATERIALS.snake);
        headMesh.castShadow = true;
        const snake = [{ x: 0, y: 0, z: 0, mesh: headMesh }];
        scene.add(headMesh);

        // Food and power-up setup
        const food = new THREE.Mesh(GAME_CONFIG.GEOMETRIES.food, GAME_CONFIG.MATERIALS.food);
        const powerUp = new THREE.Mesh(GAME_CONFIG.GEOMETRIES.powerUp, GAME_CONFIG.MATERIALS.powerUp);
        food.castShadow = true;
        powerUp.castShadow = true;

        // Initialize game state
        const game: GameState = {
            scene,
            camera,
            renderer,
            snake,
            direction: { x: 1, y: 0, z: 0, magnitude: 0 },
            nextDirection: { x: 1, y: 0, z: 0, magnitude: 0 },
            food,
            powerUp,
            gameLoop: 0,
            score: 0,
            isPaused: false,
            difficulty,
            powerUpActive: false,
            lastMoveTime: 0,
            cameraState
        };
        gameRef.current = game;

        // Initialize controllers
        const cameraController = new CameraController(game);
        const gameManager = new GameManager(game, setScore, setMultiplier);
        const inputController = new InputController(game, setIsPaused, setDifficulty, setShowDevInfo);

        // Spawn initial food
        gameManager.spawnFood();
        scene.add(food);

        // Add event listeners
        window.addEventListener('keydown', inputController.handleKeyDown);

        // Animation setup
        const targetFrameRate = 60;
        const frameInterval = 1000 / targetFrameRate;
        let lastFrameTime = 0;

        // Main animation loop
        animateRef.current = (currentTime: number) => {
            const deltaTime = currentTime - lastFrameTime;

            if (deltaTime < frameInterval) {
                game.gameLoop = requestAnimationFrame(animateRef.current!);
                return;
            }

            lastFrameTime = currentTime;

            if (!game.isPaused) {
                // Reduced baseSpeed from 0.15 to 0.05 for slower movement
                const baseSpeed = 0.0000000000000000001;
                const difficultyMultiplier = {
                    easy: 0.7,
                    medium: 1.0,
                    hard: 1.4
                }[game.difficulty];

                // Apply movement every frame
                game.direction = { ...game.nextDirection };

                // Scale the movement by deltaTime and difficulty
                const moveScale = (deltaTime / 1000) * baseSpeed * difficultyMultiplier;
                game.direction.x *= moveScale;
                game.direction.z *= moveScale;

                gameManager.moveSnake();
            }

            // Update camera
            cameraController.update(currentTime, deltaTime);

            // Animate power-up
            if (powerUp.parent === scene) {
                powerUp.rotation.y += 0.05;
                powerUp.position.y = Math.sin(currentTime * 0.003) * 0.2 + 0.5;
            }

            renderer.render(scene, camera);
            game.gameLoop = requestAnimationFrame(animateRef.current!);
        };
        // Handle window resize
        let resizeTimeout: NodeJS.Timeout;
        const handleResize = () => {
            clearTimeout(resizeTimeout);
            resizeTimeout = setTimeout(() => {
                camera.aspect = window.innerWidth / window.innerHeight;
                camera.updateProjectionMatrix();
                renderer.setSize(window.innerWidth, window.innerHeight);
            }, 100);
        };

        window.addEventListener('resize', handleResize);
        game.gameLoop = requestAnimationFrame(animateRef.current);

        // Cleanup
        return () => {
            if (gameRef.current) {
                cancelAnimationFrame(gameRef.current.gameLoop);
                window.removeEventListener('keydown', inputController.handleKeyDown);
                window.removeEventListener('resize', handleResize);
                mountRef.current?.removeChild(gameRef.current.renderer.domElement);
            }
        };
    }, [difficulty]);

    return (
        <div className="relative w-full h-screen">
            <div ref={mountRef} className="w-full h-screen" />
            {/* Dev Overlay */}
            <DevOverlay gameRef={gameRef} isEnabled={showDevInfo} />

            <div className="absolute top-4 right-4 bg-black/70 text-white px-6 py-3 rounded-lg font-bold space-y-2" style={{ width: '200px', position: 'absolute', bottom: '10rem', left: '4rem' }}>
                <div>Score: {score}</div>
                <div>Difficulty: {difficulty}</div>
                {multiplier > 1 && <div>Power-up Active! (2x Points)</div>}
                {isPaused && <div className="text-yellow-400">PAUSED</div>}
            </div>
            <div className="absolute bottom-4 left-4 bg-black/70 text-white px-4 py-2 rounded-lg" style={{ width: '200px', position: 'absolute', bottom: '4rem', left: '4rem' }}>
                <div>Controls:</div>
                <div>WASD / Arrow Keys - Move</div>
                <div>P - Pause</div>
                <div>1/2/3 - Change Difficulty</div>
            </div>
        </div>
    );
};

export default SnakeGame;